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

  function rpc(name: string, params: Record<string, unknown>, service?: string) {
    return fetch(`${baseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        authorization: service ? 'Bearer ' + service : authorization!,
        apikey: service || anonKey!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(10000),
    });
  }

  const params = { target_company: companyId, target_access_key: accessKey };
  async function submit(source?: string) {
    const response = await rpc('reprocess_meudanfe', { ...params, source });
    const result = await response.json();
    if (!response.ok || result.code) return failure(result, response.status === 403 ? 403 : 422);
    if (result.invoice_id) return respond({ invoice_id: result.invoice_id });
    if (result.status === 'miss' && !source) return null;
    return failure(null, 500);
  }
  try {
    const local = await submit();
    if (local) return local;
    const apiKey = Deno.env.get('MEUDANFE_API_KEY');
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!apiKey || !service) return failure({ code: 'config' }, 503);
    const reservation = await rpc('reserve_meudanfe_lookup', params);
    const result = await reservation.json();
    if (!reservation.ok) return failure(result, reservation.status);
    if (result.invoice_id) return respond({ invoice_id: result.invoice_id });
    if (result.status === 'cached') return (await submit()) ?? failure({ code: 'pending' }, 503);
    if (result.status !== 'reserved') return failure({ code: result.status }, 429);
    let version = result.version;
    async function advance(event: string, payload?: string) {
      const r = await rpc(
        'advance_meudanfe',
        {
          target_attempt: result.attempt_id,
          target_owner: result.owner,
          expected_version: version,
          event,
          payload,
        },
        service,
      );
      if (!r.ok) throw new Error('coordination');
      const next = await r.json();
      version = next.version;
      return next.phase;
    }
    let source: string;
    let uncertain = result.mode !== 'initial';
    try {
      source = await fetchInvoiceXml(accessKey, apiKey, fetch, undefined, async () => {
        if (uncertain) return false;
        uncertain = true;
        return (await advance('send')) === 'sent';
      });
    } catch {
      await advance('failed');
      return failure({ code: uncertain ? 'pending' : 'external' }, 503);
    }
    if ((await advance('received', source)) !== 'received')
      return failure({ code: 'pending' }, 503);
    return (await submit(source)) ?? failure(null, 500);
  } catch {
    return failure(null, 500);
  }
});
