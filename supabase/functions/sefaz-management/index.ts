import { parsePkcs12 } from '../_shared/certificate.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return respond({ error: 'Método não permitido.' }, 405);
  const authorization = request.headers.get('Authorization') || '';
  const token = authorization.replace(/^Bearer\s+/i, '');
  const baseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!token || !baseUrl || !anonKey || !serviceKey)
    return respond({ error: 'Autenticação ou configuração do backend indisponível.' }, 401);

  try {
    const userResponse = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    });
    if (!userResponse.ok) return respond({ error: 'Sessão inválida ou expirada.' }, 401);
    const user = await userResponse.json();
    const body = await request.json();
    const companyId = String(body.companyId || '');
    if (!/^[0-9a-f-]{36}$/i.test(companyId)) return respond({ error: 'Empresa inválida.' }, 400);
    const statusResponse = await fetch(`${baseUrl}/rest/v1/rpc/get_sefaz_certificate_status`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ target_company: companyId }),
    });
    const companyStatus = await statusResponse.json();
    if (!statusResponse.ok)
      return respond(
        { error: 'Apenas administrador autorizado da empresa pode gerir o certificado.' },
        403,
      );

    if (body.action === 'upload_certificate') {
      if (
        !/\.(pfx|p12)$/i.test(String(body.filename || '')) ||
        typeof body.pfxBase64 !== 'string' ||
        body.pfxBase64.length > 11200000 ||
        typeof body.password !== 'string' ||
        !body.password
      )
        return respond({ error: 'Arquivo ou senha inválido.' }, 400);
      if (atob(body.pfxBase64).length > 8 * 1024 * 1024)
        return respond({ error: 'Certificado excede limite de 8 MiB.' }, 413);
      const certificate = parsePkcs12(body.pfxBase64, body.password);
      if (certificate.cnpj !== companyStatus.cnpj) {
        certificate.privateKeyPem = '';
        return respond({ error: 'CNPJ titular do certificado difere da empresa recebedora.' }, 422);
      }
      if (new Date(certificate.expiresAt) <= new Date()) {
        certificate.privateKeyPem = '';
        return respond({ error: 'Certificado A1 vencido.' }, 422);
      }
      const stored = await fetch(`${baseUrl}/rest/v1/rpc/replace_sefaz_certificate`, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          actor_id: user.id,
          target_company: companyId,
          cert_cnpj: certificate.cnpj,
          cert_valid_from: certificate.validFrom,
          cert_expires_at: certificate.expiresAt,
          cert_fingerprint: certificate.fingerprint,
          cert_base64: body.pfxBase64,
          cert_password: body.password,
        }),
      });
      certificate.privateKeyPem = '';
      if (!stored.ok)
        return respond(
          {
            error:
              'Não foi possível armazenar certificado. Revise permissão e configuração do Vault.',
          },
          stored.status,
        );
      return respond({ status: 'active', metadata: await stored.json() });
    }

    if (body.action === 'test_connection') {
      const connectorUrl = Deno.env.get('SEFAZ_CONNECTOR_URL');
      const connectorToken = Deno.env.get('SEFAZ_INTERNAL_TOKEN');
      if (!connectorUrl || !connectorToken)
        return respond({ error: 'Conector fiscal seguro não está configurado.' }, 503);
      let outcome = { ok: false, code: '', message: 'Teste SEFAZ falhou.' };
      let responseCode = 502;
      try {
        const result = await fetch(`${connectorUrl.replace(/\/$/, '')}/connection-test`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${connectorToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            companyId,
            accessKey: String(body.accessKey || '').replace(/\D/g, ''),
            environment: body.environment,
          }),
          signal: AbortSignal.timeout(25000),
        });
        const resultBody = await result.json().catch(() => ({}));
        responseCode = result.status;
        outcome = {
          ok: result.ok,
          code: String(resultBody.resultCode || ''),
          message: String(resultBody.message || resultBody.error || 'Teste SEFAZ falhou.').slice(
            0,
            300,
          ),
        };
      } catch {
        outcome.message = 'Conector fiscal indisponível ou tempo limite excedido.';
      }
      const auditResponse = await fetch(`${baseUrl}/rest/v1/rpc/record_sefaz_connection_test`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target_company: companyId,
          test_environment: body.environment === 'production' ? 'production' : 'homologation',
          succeeded: outcome.ok,
          result_code: outcome.code,
          test_error: outcome.ok ? '' : outcome.message,
        }),
      }).catch(() => null);
      if (!auditResponse?.ok)
        return respond({ error: 'Teste executado, mas não foi possível gravar a auditoria.' }, 503);
      return outcome.ok
        ? respond({ status: 'tested', message: outcome.message, resultCode: outcome.code })
        : respond({ error: outcome.message }, responseCode);
    }

    return respond(
      { error: `Ação não suportada (${String(body.action || '').slice(0, 40)}).` },
      400,
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Falha não identificada.';
    return respond({ error: reason.slice(0, 240) }, 422);
  }
});
