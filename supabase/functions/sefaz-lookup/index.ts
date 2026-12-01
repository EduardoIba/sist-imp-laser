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
  const baseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!baseUrl || !anonKey || !token) return respond({ error: 'Sessão indisponível.' }, 401);
  try {
    const user = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    });
    if (!user.ok) return respond({ error: 'Sessão inválida ou expirada.' }, 401);
    const body = await request.json();
    if (body.action === 'enqueue') {
      const result = await fetch(`${baseUrl}/rest/v1/rpc/enqueue_sefaz_lookup`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target_company: body.companyId,
          target_access_key: String(body.accessKey || '').replace(/\D/g, ''),
        }),
      });
      const job = await result.json();
      if (!result.ok)
        return respond(
          { error: job.message || 'Não foi possível iniciar consulta fiscal.' },
          result.status,
        );
      return respond(job, 202);
    }
    if (body.action === 'retry') {
      const result = await fetch(`${baseUrl}/rest/v1/rpc/get_sefaz_lookup_status`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ target_job: body.jobId }),
      });
      const status = await result.json();
      if (!result.ok) return respond({ error: 'Consulta não encontrada ou sem permissão.' }, 403);
      return respond(status);
    }
    return respond({ error: 'Ação não suportada.' }, 400);
  } catch {
    return respond(
      { error: 'Falha ao iniciar consulta. Importe XML manualmente ou tente novamente.' },
      503,
    );
  }
});
