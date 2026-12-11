import assert from 'node:assert/strict';
import test from 'node:test';

let handler;
const env = {
  SUPABASE_URL: 'https://project.example.invalid',
  SUPABASE_ANON_KEY: 'public-test',
  SUPABASE_SERVICE_ROLE_KEY: 'private-test',
  IMPORTLASER_PASSWORD_REDIRECT_URL: 'http://localhost:5173/senha',
};
globalThis.Deno = {
  env: { get: (name) => env[name] },
  serve: (callback) => {
    handler = callback;
  },
};
await import('./index.ts');
delete globalThis.Deno;

const accountId = 'd8e7c605-e1d7-4e75-bfc9-af8ea8db9270';
const candidate = {
  action: 'invite',
  username: 'vendas1',
  fullName: 'Conta de teste',
  role: 'vendedor',
  email: 'test@example.invalid',
  companies: ['c48cd90f-94c2-4213-9006-089aa66d43d5'],
};

async function request(body) {
  globalThis.Deno = { env: { get: (name) => env[name] } };
  try {
    return await handler(
      new Request(env.SUPABASE_URL, {
        method: 'POST',
        headers: { Authorization: 'Bearer master-test' },
        body: JSON.stringify(body),
      }),
    );
  } finally {
    delete globalThis.Deno;
  }
}

test('Cadastro mantém a identidade criada se o serviço não autorizar o destinatário', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async (url) => {
    switch (url.pathname) {
      case '/auth/v1/user':
        return Response.json({ id: 'master-test' });
      case '/rest/v1/rpc/stage_account_invite':
        return Response.json(null);
      case '/auth/v1/admin/users':
        return Response.json({ id: accountId });
      case '/auth/v1/invite':
        return Response.json({ error_code: 'email_address_not_authorized' }, { status: 400 });
      default:
        throw new Error('Chamada inesperada');
    }
  });
  const response = await request(candidate);
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.accountId, accountId);
  assert.equal(result.inviteAccepted, false);
  assert.match(result.warning, /SMTP próprio/);
  const stage = JSON.parse(fetch.mock.calls[1].arguments[1].body);
  const auth = JSON.parse(fetch.mock.calls[2].arguments[1].body);
  assert.deepEqual(stage.company_ids, candidate.companies);
  assert.equal(auth.user_metadata.importlaser_invite, stage.invite_nonce);
  assert.equal(auth.user_metadata.full_name, candidate.fullName);
  assert.equal(auth.email_confirm, false);
  assert.equal(
    fetch.mock.calls[3].arguments[0].searchParams.get('redirect_to'),
    env.IMPORTLASER_PASSWORD_REDIRECT_URL,
  );
});

test('Usuário inválido recebe erro específico antes de gravar ou enviar', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () =>
    Response.json({ id: 'master-test' }),
  );
  const response = await request({ ...candidate, username: 'vendas 1' });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /caracteres no usuário/);
  assert.equal(fetch.mock.callCount(), 1);
});

for (const confirmed of [false, true]) {
  test(`Reenvio de conta pendente, e-mail confirmado=${confirmed}, usa a mesma identidade`, async (context) => {
    const fetch = context.mock.method(globalThis, 'fetch', async (url) => {
      if (url.pathname === '/rest/v1/rpc/list_managed_accounts') {
        return Response.json([
          {
            id: accountId,
            email: candidate.email,
            is_active: true,
            invite_pending: true,
            email_confirmed: confirmed,
          },
        ]);
      }
      assert.equal(url.pathname, confirmed ? '/auth/v1/otp' : '/auth/v1/invite');
      return Response.json({});
    });
    const response = await request({ action: 'resend', id: accountId });
    assert.deepEqual(await response.json(), { inviteAccepted: true });
    assert.equal(fetch.mock.callCount(), 2);
    const body = JSON.parse(fetch.mock.calls[1].arguments[1].body);
    if (confirmed) assert.equal(body.create_user, false);
    else assert.equal(body.data.importlaser_invite, 'existing-account-only');
  });
}

test('Recuperação de senha usa apenas o endpoint de recuperação', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const response = await request({ action: 'recover', email: candidate.email });
  assert.deepEqual(await response.json(), { accepted: true });
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[0].pathname, '/auth/v1/recover');
});
