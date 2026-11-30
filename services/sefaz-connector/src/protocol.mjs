import { gunzipSync } from 'node:zlib';

export function validateAccessKey(value) {
  const key = String(value || '');
  if (!/^\d{44}$/.test(key)) return false;
  let sum = 0;
  for (let index = 42, weight = 2; index >= 0; index--, weight = weight === 9 ? 2 : weight + 1) {
    sum += Number(key[index]) * weight;
  }
  const remainder = sum % 11;
  const checkDigit = remainder < 2 ? 0 : 11 - remainder;
  return Number(key[43]) === checkDigit;
}

export function xmlUnescape(value) {
  return String(value)
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
}

export function tagValue(xml, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const value =
    String(xml).match(
      new RegExp(
        `<(?:(?:[\\w.-]+):)?${escaped}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${escaped}>`,
        'i',
      ),
    )?.[1] || '';
  return xmlUnescape(value);
}

export function soapEnvelope(operation, namespace, payload) {
  return `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><${operation} xmlns="${namespace}"><nfeDadosMsg>${String(payload)}</nfeDadosMsg></${operation}></soap12:Body></soap12:Envelope>`;
}

export function makeDistributionRequest(cnpj, key, targetEnvironment = 'homologation') {
  if (!validateAccessKey(key)) throw new Error('Chave de acesso inválida.');
  if (!/^\d{14}$/.test(String(cnpj || ''))) throw new Error('CNPJ destinatário inválido.');
  const tpAmb = targetEnvironment === 'production' ? '1' : '2';
  return `<distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>${tpAmb}</tpAmb><cUFAutor>91</cUFAutor><CNPJ>${cnpj}</CNPJ><consChNFe><chNFe>${key}</chNFe></consChNFe></distDFeInt>`;
}

export function decodedDocuments(body) {
  const documents = [];
  const pattern = /<(?:[\w.-]+:)?docZip\b[^>]*>([^<]+)<\//gi;
  for (const [, encoded] of String(body).matchAll(pattern)) {
    try {
      documents.push(
        gunzipSync(Buffer.from(xmlUnescape(encoded.trim()), 'base64')).toString('utf8'),
      );
    } catch {
      throw new Error('Documento SEFAZ compactado inválido.');
    }
  }
  return documents;
}

export function retryDelay(attempt, maxDelayMs = 30 * 60_000) {
  const normalizedAttempt = Math.max(1, Math.floor(Number(attempt) || 1));
  return Math.min(maxDelayMs, 30_000 * 2 ** Math.min(normalizedAttempt - 1, 20));
}
