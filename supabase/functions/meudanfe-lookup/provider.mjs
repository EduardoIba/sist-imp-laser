const apiUrl = 'https://api.meudanfe.com.br/v2';
const maxResponseBytes = 24 * 1024 * 1024;

async function readJson(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxResponseBytes) throw new Error('Resposta do MeuDanfe acima do limite.');
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function fetchInvoiceXml(
  key,
  apiKey,
  fetchRequest = fetch,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  authorizeSend = async () => false,
) {
  const signal = AbortSignal.timeout(18000);
  async function call(method, path) {
    const response = await fetchRequest(apiUrl + path + key, {
      method,
      headers: { 'Api-Key': apiKey, Accept: 'application/json' },
      signal,
      redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (method === 'GET' && response.status === 404) return null;
      throw new Error('MeuDanfe indisponível.');
    }
    const json = await readJson(response);
    if (!json) throw new Error('Resposta indisponível.');
    return json;
  }

  let document = await call('GET', '/fd/get/xml/');
  if (document === null) {
    if (!(await authorizeSend())) throw new Error('Consulta indisponível para reenvio.');
    signal.throwIfAborted();
    const result = await call('PUT', '/fd/add/');
    if (
      result.value !== key ||
      result.type !== 'NFE' ||
      !['OK', 'WAITING', 'SEARCHING'].includes(result.status)
    )
      throw new Error('Resultado indisponível.');
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt || result.status !== 'OK') await wait(2000);
      document = await call('GET', '/fd/get/xml/');
      if (document !== null) break;
    }
  }

  if (
    document?.type !== 'NFE' ||
    document.format !== 'XML' ||
    typeof document.data !== 'string' ||
    !document.data.trim()
  )
    throw new Error('XML completo ainda indisponível no MeuDanfe.');
  return document.data;
}
