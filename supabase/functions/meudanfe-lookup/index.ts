import { fetchInvoiceXml } from './provider.mjs';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return respond({ error: 'Método não permitido.' }, 405);
  const baseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const authorization = request.headers.get('Authorization');
  if (!baseUrl || !anonKey || !authorization?.startsWith('Bearer '))
    return respond({ error: 'Sessão indisponível.' }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return respond({ error: 'Consulta inválida.' }, 400);
  }
  const { companyId, accessKey } = body ?? {};
  if (
    typeof companyId !== 'string' ||
    typeof accessKey !== 'string' ||
    !/^[0-9]{20}55[0-9]{22}$/.test(accessKey)
  )
    return respond({ error: 'Informe uma chave numérica de NF-e modelo 55.' }, 400);

  function rpc(name: string, params: Record<string, string>) {
    return fetch(`${baseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        authorization: authorization!,
        apikey: anonKey!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(10000),
    });
  }

  const apiKey = Deno.env.get('MEUDANFE_API_KEY');
  if (!apiKey) return respond({ error: 'MeuDanfe ainda não configurado.' }, 503);
  const params = { target_company: companyId, target_access_key: accessKey };
  try {
    const reservation = await rpc('reserve_meudanfe_lookup', params);
    if (!reservation.ok)
      return respond({ error: 'Consulta não autorizada ou chave inválida.' }, reservation.status);
    const result = await reservation.json();
    if (result.invoice_id) return respond(result);
    if (result.status !== 'reserved')
      return respond(
        {
          error:
            result.status === 'cooldown'
              ? 'Esta chave já foi consultada. Aguarde cinco minutos antes de tentar novamente.'
              : 'Limite de consultas atingido. Aguarde ou use uma alternativa.',
        },
        429,
      );

    const source = await fetchInvoiceXml(accessKey, apiKey);
    const imported = await rpc('import_meudanfe_xml', { ...params, source });
    if (!imported.ok)
      return respond(
        {
          error:
            'XML recebido, mas rejeitado pela validação fiscal. Verifique a empresa e o cadastro do fornecedor.',
        },
        422,
      );
    return respond({ invoice_id: await imported.json() });
  } catch {
    return respond(
      { error: 'MeuDanfe indisponível ou XML ainda não localizado. Tente uma alternativa.' },
      503,
    );
  }
});
