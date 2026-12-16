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
    return readJson(response);
  }

  let document = await call('GET', '/fd/get/xml/');
  if (!document) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt) await wait(2000);
      const result = await call('PUT', '/fd/add/');
      if (result.value !== key || result.type !== 'NFE') break;
      if (result.status === 'OK') {
        document = await call('GET', '/fd/get/xml/');
        break;
      }
      if (!['WAITING', 'SEARCHING'].includes(result.status)) break;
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
