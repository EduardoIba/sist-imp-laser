const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Retry-After',
  'Cache-Control': 'no-store',
};

function respond(body: unknown, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { ...cors, ...headers } });
}

function deliveryFailure(status: number, code: string) {
  if (code === 'email_address_not_authorized')
    return 'O serviço de e-mail não autoriza este destinatário. Use uma caixa autorizada ou configure SMTP próprio.';
  if (status === 429) return 'O limite de envio foi atingido. Aguarde antes de reenviar.';
  return 'O Supabase não confirmou o envio. Verifique o serviço de e-mail antes de reenviar.';
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return respond({ error: 'Método inválido.' }, 405);
  const url = Deno.env.get('SUPABASE_URL') || '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const redirect = Deno.env.get('IMPORTLASER_PASSWORD_REDIRECT_URL');
  if (!url || !anon || !service) return respond({ error: 'Serviço indisponível.' }, 503);

  function post(path: string, body: unknown, token = anon, apiKey = anon) {
    return fetch(new URL(path, url), {
      signal: AbortSignal.timeout(10000),
      method: 'POST',
      headers: {
        apikey: apiKey,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  }

  async function sendWelcomeLink(email: string, destination: string, confirmed = false) {
    try {
      // The invite endpoint sends the Invite User template to an unconfirmed account.
      // If the recipient already opened the invite, OTP can issue another link for that account.
      const sent = confirmed
        ? await post('/auth/v1/otp?redirect_to=' + destination, { email, create_user: false })
        : await post(
            '/auth/v1/invite?redirect_to=' + destination,
            {
              email,
              // Auth ignores this metadata for existing users. The provisioning trigger rejects
              // this marker on insert if the account disappeared before the invite is sent.
              data: { importlaser_invite: 'existing-account-only' },
            },
            service,
            service,
          );
      if (sent.ok) return { inviteAccepted: true };
      const error = await sent.json().catch(() => null);
      return { inviteAccepted: false, warning: deliveryFailure(sent.status, error?.error_code) };
    } catch {
      return { inviteAccepted: false, warning: deliveryFailure(503, '') };
    }
  }

  try {
    const body = await request.json();
    if (body.action === 'login') {
      const username = String(body.username || '');
      if (
        !/^[a-z0-9][a-z0-9._-]{0,62}[a-z0-9]$/.test(username) ||
        typeof body.password !== 'string' ||
        !body.password
      ) {
        return respond({ error: 'Usuário ou senha inválidos.' }, 400);
      }
      const lookup = await post(
        '/rest/v1/rpc/lookup_account_login',
        {
          account_username: username,
        },
        service,
        service,
      );
      if (!lookup.ok) return respond({ error: 'Serviço indisponível.' }, 503);
      const email = await lookup.json();
      const result = await post('/auth/v1/token?grant_type=password', {
        email: email || 'conta-inexistente@login.importlaser.invalid',
        password: body.password,
      });
      if (result.status === 429) {
        return respond({ error: 'Muitas tentativas.' }, 429, {
          'Retry-After': result.headers.get('Retry-After') || '60',
        });
      }
      if (!email || !result.ok) return respond({ error: 'Usuário ou senha inválidos.' }, 401);
      return respond(await result.json());
    }

    if (!redirect)
      return respond({ error: 'Redirecionamento de primeiro acesso não configurado.' }, 503);
    const destination = encodeURIComponent(redirect);
    if (body.action === 'recover') {
      const email = String(body.email || '')
        .trim()
        .toLowerCase();
      const result = await post('/auth/v1/recover?redirect_to=' + destination, { email });
      if (result.status === 429)
        return respond({ error: 'Aguarde antes de pedir outro link.' }, 429);
      if (!result.ok && result.status >= 500)
        return respond({ error: 'Serviço de e-mail indisponível.' }, 503);
      return respond({ accepted: true });
    }

    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return respond({ error: 'Sessão inválida.' }, 401);
    if (body.action === 'invite') {
      const identity = await fetch(new URL('/auth/v1/user', url), {
        signal: AbortSignal.timeout(10000),
        headers: { apikey: anon, Authorization: 'Bearer ' + token },
      });
      if (!identity.ok) return respond({ error: 'Sessão inválida.' }, 401);
      const actor = await identity.json();
      const nonce = crypto.randomUUID();
      const email = String(body.email || '')
        .trim()
        .toLowerCase();
      const username = String(body.username || '')
        .trim()
        .toLowerCase();
      const fullName = String(body.fullName || '').trim();
      if (!fullName || fullName.length > 160)
        return respond({ error: 'Informe o nome completo, com até 160 caracteres.' }, 400);
      if (!/^[a-z0-9][a-z0-9._-]{0,62}[a-z0-9]$/.test(username))
        return respond(
          {
            error:
              'Use de 2 a 64 caracteres no usuário. Comece e termine com letra ou número. No meio, você também pode usar ponto, hífen e sublinhado.',
          },
          400,
        );
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        email.endsWith('@login.importlaser.invalid')
      )
        return respond({ error: 'Informe um e-mail válido para receber o convite.' }, 400);
      if (!['vendedor', 'comprador', 'conferente', 'administrador'].includes(body.role))
        return respond({ error: 'Selecione um perfil válido.' }, 400);
      if (
        !Array.isArray(body.companies) ||
        !body.companies.length ||
        !body.companies.every(
          (id: unknown) =>
            typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id),
        )
      )
        return respond({ error: 'Selecione pelo menos uma empresa ativa.' }, 400);
      const staged = await post(
        '/rest/v1/rpc/stage_account_invite',
        {
          request_actor: actor.id,
          invite_nonce: nonce,
          account_username: username,
          account_email: email,
          account_name: fullName,
          account_role: body.role,
          company_ids: body.companies,
        },
        service,
        service,
      );
      if (!staged.ok) {
        const failure = await staged.json().catch(() => null);
        return respond(
          {
            error:
              failure?.message === 'Confira os dados da conta e selecione empresas ativas'
                ? 'Uma das empresas selecionadas deixou de estar ativa. Atualize a lista e selecione novamente.'
                : failure?.message || 'Não foi possível validar a conta.',
          },
          staged.status,
        );
      }
      const created = await post(
        '/auth/v1/admin/users',
        {
          email,
          email_confirm: false,
          user_metadata: { importlaser_invite: nonce, full_name: fullName },
        },
        service,
        service,
      );
      if (!created.ok)
        return respond(
          {
            error:
              'O Supabase não confirmou a criação da conta. Confira a lista antes de tentar novamente.',
          },
          502,
        );
      const account = await created.json();
      return respond(
        { accountId: account.id, ...(await sendWelcomeLink(email, destination)) },
        201,
      );
    }

    if (body.action === 'resend') {
      const result = await post('/rest/v1/rpc/list_managed_accounts', {}, token);
      if (!result.ok) return respond({ error: 'Perfil sem permissão.' }, 403);
      const accounts = await result.json();
      const account = accounts.find((row: { id: string }) => row.id === body.id);
      if (!account?.email || !account.is_active || !account.invite_pending)
        return respond({ error: 'Conta ativa com convite pendente não encontrada.' }, 400);
      return respond(await sendWelcomeLink(account.email, destination, account.email_confirmed));
    }

    return respond({ error: 'Ação inválida.' }, 400);
  } catch {
    return respond(
      {
        error:
          'Não foi possível confirmar a operação. Confira a lista de contas antes de repetir o cadastro.',
      },
      500,
    );
  }
});
