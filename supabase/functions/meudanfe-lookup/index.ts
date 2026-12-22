import { fetchInvoiceXml } from './provider.mjs';

import { fiscalFailure } from './errors.mjs';
function failure(reason: unknown, status: number) {
  const body = fiscalFailure(reason);
  if (body.code === 'internal') console.error('fiscal', body.reference);
  return respond(body, body.code === 'internal' ? 500 : status);
}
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
    return failure({ code: 'F0807' }, 400);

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
  if (!apiKey) return failure({ code: 'config' }, 503);
  const params = { target_company: companyId, target_access_key: accessKey };
  try {
    const cached = await rpc('reprocess_meudanfe', params);
    const hit = await cached.json();
    if (!cached.ok || hit.code) return failure(hit, cached.status === 403 ? 403 : 422);
    if (hit.invoice_id) return respond(hit);
    if (hit.status !== 'miss') return failure(null, 500);
    const reservation = await rpc('reserve_meudanfe_lookup', params);
    if (!reservation.ok) return failure(await reservation.json(), reservation.status);
    const result = await reservation.json();
    if (result.invoice_id) return respond(result);
    if (result.status !== 'reserved') return failure({ code: result.status }, 429);
    let source;
    try {
      source = await fetchInvoiceXml(accessKey, apiKey);
    } catch {
      return failure({ code: 'external' }, 503);
    }
    const imported = await rpc('import_meudanfe_xml', { ...params, source });
    if (!imported.ok) return failure(await imported.json(), 422);
    return respond({ invoice_id: await imported.json() });
  } catch {
    return failure(null, 500);
  }
});
