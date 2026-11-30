import http from 'node:http';
import https from 'node:https';
import { timingSafeEqual } from 'node:crypto';
import forge from 'node-forge';
import { certificateFromPfx } from './certificate.mjs';
import { signManifestationEvent } from './manifestation.mjs';
import { SignedXml } from 'xml-crypto';
import { DOMParser } from '@xmldom/xmldom';
import {
  decodedDocuments,
  makeDistributionRequest,
  retryDelay,
  soapEnvelope,
  tagValue,
  validateAccessKey,
} from './protocol.mjs';

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '127.0.0.1';
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const internalToken = process.env.SEFAZ_INTERNAL_TOKEN;
const environment =
  process.env.SEFAZ_NFE_ENVIRONMENT === 'production' ? 'production' : 'homologation';
const endpointFor = (targetEnvironment) =>
  targetEnvironment === 'production'
    ? process.env.SEFAZ_DISTRIBUTION_URL_PRODUCTION
    : process.env.SEFAZ_DISTRIBUTION_URL_HOMOLOGATION;
const eventEndpointFor = (targetEnvironment) =>
  targetEnvironment === 'production'
    ? process.env.SEFAZ_EVENT_URL_PRODUCTION
    : process.env.SEFAZ_EVENT_URL_HOMOLOGATION;

async function rpc(name, args = {}) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`Supabase RPC ${name} falhou (${response.status}).`);
  return response.json();
}

function postSoap(url, pfxBase64, password, payload, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const destination = new URL(url);
    const request = https.request(
      destination,
      {
        method: 'POST',
        pfx: Buffer.from(pfxBase64, 'base64'),
        passphrase: password,
        rejectUnauthorized: true,
        servername: destination.hostname,
        headers: {
          'Content-Type': 'application/soap+xml; charset=utf-8',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: timeoutMs,
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
          if (body.length > 8_000_000) request.destroy(new Error('Resposta SEFAZ excede limite.'));
        });
        response.on('end', () =>
          response.statusCode >= 200 && response.statusCode < 300
            ? resolve(body)
            : reject(new Error(`SEFAZ respondeu HTTP ${response.statusCode}.`)),
        );
      },
    );
    request.on('timeout', () => request.destroy(new Error('Tempo limite da SEFAZ excedido.')));
    request.on('error', reject);
    request.end(payload);
  });
}

function validateAuthorizedXml(xml, accessKey) {
  const errors = [];
  const document = new DOMParser({
    onError: (level, message) => {
      if (level === 'error' || level === 'fatalError') errors.push(message);
    },
  }).parseFromString(xml, 'application/xml');
  if (errors.length) throw new Error('XML recebido da SEFAZ é malformado.');
  const elements = document.getElementsByTagName('*');
  let info = null;
  let signatureElement = null;
  let issuerCnpj = '';
  for (let index = 0; index < elements.length; index++) {
    const element = elements.item(index);
    if (element.localName === 'infNFe') info = element;
    if (
      element.localName === 'Signature' &&
      element.namespaceURI === 'http://www.w3.org/2000/09/xmldsig#'
    )
      signatureElement = element;
    if (element.localName === 'emit') {
      for (let childIndex = 0; childIndex < element.childNodes.length; childIndex++) {
        const child = element.childNodes.item(childIndex);
        if (child.localName === 'CNPJ') issuerCnpj = child.textContent.trim();
      }
    }
  }
  if (!info || info.getAttribute('Id') !== `NFe${accessKey}`)
    throw new Error('Chave do XML retornado diverge da consulta.');
  if (!signatureElement) throw new Error('Assinatura digital da NF-e ausente.');
  const certificates = signatureElement.getElementsByTagNameNS(
    'http://www.w3.org/2000/09/xmldsig#',
    'X509Certificate',
  );
  const signerBase64 = certificates.item(0)?.textContent?.replace(/\s/g, '');
  if (!signerBase64) throw new Error('Certificado do signatário ausente na assinatura fiscal.');
  const signerDer = forge.asn1.fromDer(
    forge.util.createBuffer(Buffer.from(signerBase64, 'base64').toString('binary')),
  );
  const signer = forge.pki.certificateFromAsn1(signerDer);
  const signerPem = forge.pki.certificateToPem(signer);
  const signerCnpj = signer.subject.attributes
    .map((attribute) => String(attribute.value))
    .join(' ')
    .match(/(?:^|\D)(\d{14})(?:\D|$)/)?.[1];
  if (!signerCnpj || signerCnpj !== issuerCnpj)
    throw new Error('CNPJ do certificado assinante diverge do emitente.');
  const verifier = new SignedXml({ publicCert: signerPem });
  verifier.loadSignature(signatureElement);
  if (!verifier.checkSignature(xml)) throw new Error('Assinatura digital da NF-e inválida.');
  const protocolMatch = xml.match(/<(?:[\w.-]+:)?protNFe\b[\s\S]*?<\/(?:[\w.-]+:)?protNFe>/i);
  if (!protocolMatch) throw new Error('Protocolo de autorização da NF-e ausente.');
  const protocolStatus = tagValue(protocolMatch[0], 'cStat');
  if (!['100', '150'].includes(protocolStatus))
    throw new Error(`NF-e não está autorizada (cStat ${protocolStatus || 'ausente'}).`);
  return { protocol: tagValue(protocolMatch[0], 'nProt'), protocolStatus };
}

async function sendManifestation(companyId, key, cnpj, material, eventType, queued = null) {
  if (queued?.status === 'accepted') return queued;
  if (queued && queued.status !== 'queued') return queued;
  const eligibility = await rpc('can_send_sefaz_manifestation', {
    target_company: companyId,
    target_access_key: key,
    target_event_type: eventType,
    target_environment: environment,
  });
  if (!eligibility?.allowed || eligibility.cnpj !== cnpj)
    throw new Error(eligibility?.reason || 'CNPJ fiscal não autorizado.');
  const eventEndpoint = eventEndpointFor(environment);
  if (!eventEndpoint) throw new Error('Endpoint de eventos SEFAZ não configurado.');
  await rpc('update_sefaz_manifestation', {
    target_company: companyId,
    target_access_key: key,
    target_event_type: eventType,
    new_status: 'processing',
    new_event_at: null,
    new_protocol: '',
    new_result_code: '',
    new_error: '',
  });
  let response;
  try {
    const signedEvent = signManifestationEvent(
      key,
      cnpj,
      material.certificate_base64,
      material.password,
      eventType,
      environment,
    );
    const envelope = soapEnvelope(
      'nfeRecepcaoEvento',
      'http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4',
      signedEvent,
    );
    response = await postSoap(
      eventEndpoint,
      material.certificate_base64,
      material.password,
      envelope,
    );
  } catch (error) {
    await rpc('update_sefaz_manifestation', {
      target_company: companyId,
      target_access_key: key,
      target_event_type: eventType,
      new_status: 'failed',
      new_event_at: new Date().toISOString(),
      new_protocol: '',
      new_result_code: '',
      new_error: `Resultado de transmissao incerto; nao repetir automaticamente. ${error instanceof Error ? error.message.slice(0, 300) : ''}`,
    }).catch(() => {});
    throw error;
  }
  const eventResult = tagValue(response, 'retEvento') || response;
  const cStat = tagValue(eventResult, 'cStat');
  const protocol = tagValue(eventResult, 'nProt');
  const accepted = cStat === '135' || cStat === '136';
  await rpc('update_sefaz_manifestation', {
    target_company: companyId,
    target_access_key: key,
    target_event_type: eventType,
    new_status: accepted ? 'accepted' : 'rejected',
    new_event_at: new Date().toISOString(),
    new_protocol: protocol,
    new_result_code: cStat,
    new_error: accepted ? '' : tagValue(eventResult, 'xMotivo').slice(0, 400),
  });
  if (!accepted) throw new Error(`Ciência rejeitada pela SEFAZ (${cStat}).`);
  return { status: 'accepted', protocol, result_code: cStat };
}

async function processJob(jobId, claimed = false) {
  if (!claimed && !(await rpc('claim_sefaz_job', { target_job: jobId }))) return;
  const details = await rpc('read_sefaz_job', { target_job: jobId });
  const { job, settings } = details || {};
  if (!job || ['imported', 'failed', 'already_imported'].includes(job.status)) return;
  if (settings?.consultation_enabled === false)
    throw new Error('Consulta automática desabilitada para esta empresa.');
  const material = await rpc('get_sefaz_certificate_material', { target_company: job.company_id });
  if (!material) throw new Error('Certificado A1 não cadastrado ou vencido.');
  const identity = certificateFromPfx(material.certificate_base64, material.password);
  if (identity.cnpj !== material.cnpj || identity.cnpj.length !== 14)
    throw new Error('CNPJ do certificado diverge da empresa autorizada.');
  if (identity.expiresAt <= new Date() || identity.validFrom > new Date())
    throw new Error('Certificado fora da validade.');
  const endpoint = endpointFor(environment);
  if (!endpoint) throw new Error('Endpoint SEFAZ do ambiente não configurado.');
  const envelope = soapEnvelope(
    'nfeDistDFeInteresse',
    'http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe',
    makeDistributionRequest(material.cnpj, job.access_key),
  );
  const response = await postSoap(
    endpoint,
    material.certificate_base64,
    material.password,
    envelope,
  );
  const distribution = tagValue(response, 'retDistDFeInt') || response;
  const cStat = tagValue(distribution, 'cStat');
  const reason = tagValue(distribution, 'xMotivo').slice(0, 180);
  const docs = decodedDocuments(distribution);
  if (docs.some((xml) => /<(?:[\w.-]+:)?tpEvento>110111<\//i.test(xml))) {
    await rpc('update_sefaz_job', {
      target_job: job.id,
      new_status: 'failed',
      attempt_delta: 1,
      new_next_attempt: null,
      new_result_code: cStat,
      new_protocol: '',
      new_error: 'NF-e consta como cancelada na SEFAZ.',
      new_invoice_id: null,
    });
    return;
  }
  const fullXml = docs.find((xml) => /<(?:[\w.-]+:)?(?:nfeProc|NFe)\b/i.test(xml));
  if (fullXml) {
    const fiscal = validateAuthorizedXml(fullXml, job.access_key);
    const invoiceId = await rpc('import_sefaz_invoice_xml', {
      source: fullXml,
      target_company: job.company_id,
    });
    await rpc('update_sefaz_job', {
      target_job: job.id,
      new_status: 'imported',
      attempt_delta: 1,
      new_next_attempt: null,
      new_result_code: fiscal.protocolStatus,
      new_protocol: fiscal.protocol,
      new_error: '',
      new_invoice_id: invoiceId,
    });
    return;
  }
  const summary = docs.find((xml) => /<(?:[\w.-]+:)?resNFe\b/i.test(xml));
  if (summary && tagValue(summary, 'cSitNFe') === '1') {
    if (
      settings?.science_enabled &&
      settings?.fiscal_authorized_at &&
      (environment !== 'production' || settings?.production_events_enabled)
    ) {
      const existingScience = await rpc('read_sefaz_manifestation', {
        target_company: job.company_id,
        target_access_key: job.access_key,
        target_event_type: 'science',
      });
      let event = existingScience;
      if (!event)
        event = await rpc('queue_sefaz_manifestation', {
          target_company: job.company_id,
          target_access_key: job.access_key,
          target_event_type: 'science',
        });
      if (event.status === 'queued')
        event = await sendManifestation(
          job.company_id,
          job.access_key,
          material.cnpj,
          material,
          'science',
          event,
        );
      if (event?.status === 'accepted') {
        const attempt = Number(job.attempts || 0) + 1;
        const exhausted = attempt >= Number(job.max_attempts || 6);
        await rpc('update_sefaz_job', {
          target_job: job.id,
          new_status: exhausted ? 'failed' : 'summary_waiting_manifest',
          attempt_delta: 1,
          new_next_attempt: exhausted ? null : new Date(Date.now() + 60_000).toISOString(),
          new_result_code: cStat,
          new_protocol: event.protocol || '',
          new_error: exhausted
            ? 'Limite de consultas após Ciência atingido.'
            : 'Ciência registrada; aguardando liberação do XML completo.',
          new_invoice_id: null,
        });
        return;
      }
    }
    await rpc('update_sefaz_job', {
      target_job: job.id,
      new_status: 'summary_waiting_manifest',
      attempt_delta: 1,
      new_next_attempt: null,
      new_result_code: cStat,
      new_protocol: '',
      new_error:
        'Resumo disponível; Ciência automática desabilitada ou aguardando avaliação fiscal. XML manual disponível.',
      new_invoice_id: null,
    });
    return;
  }
  const attempt = Number(job.attempts || 0) + 1;
  const exhausted = attempt >= Number(job.max_attempts || 6);
  const delay = retryDelay(attempt);
  await rpc('update_sefaz_job', {
    target_job: job.id,
    new_status: exhausted ? 'failed' : 'retry_wait',
    attempt_delta: 1,
    new_next_attempt: exhausted ? null : new Date(Date.now() + delay).toISOString(),
    new_result_code: cStat,
    new_protocol: '',
    new_error: exhausted
      ? `Limite de tentativas atingido. ${reason}`
      : `XML ainda indisponível. ${reason}`,
    new_invoice_id: null,
  });
}

async function processConfirmation(event) {
  try {
    const eligibility = await rpc('can_send_sefaz_manifestation', {
      target_company: event.company_id,
      target_access_key: event.access_key,
      target_event_type: 'confirmation',
      target_environment: environment,
    });
    if (!eligibility?.allowed)
      throw new Error(eligibility?.reason || 'Recebimento não elegível para confirmação.');
    const material = await rpc('get_sefaz_certificate_material', {
      target_company: event.company_id,
    });
    if (!material) throw new Error('Certificado A1 não cadastrado ou vencido.');
    const identity = certificateFromPfx(material.certificate_base64, material.password);
    if (identity.cnpj !== eligibility.cnpj || identity.cnpj !== material.cnpj)
      throw new Error('CNPJ do certificado diverge da empresa.');
    await sendManifestation(
      event.company_id,
      event.access_key,
      identity.cnpj,
      material,
      'confirmation',
    );
  } catch (error) {
    await rpc('update_sefaz_manifestation', {
      target_company: event.company_id,
      target_access_key: event.access_key,
      target_event_type: event.event_type,
      new_status: 'failed',
      new_event_at: null,
      new_protocol: '',
      new_result_code: '',
      new_error: error instanceof Error ? error.message.slice(0, 400) : 'Falha de envio fiscal.',
    }).catch(() => {});
  }
}

async function testConnection(companyId, accessKey, targetEnvironment) {
  if (!validateAccessKey(accessKey))
    throw new Error('Informe chave autorizada válida com 44 dígitos.');
  const metadata = await rpc('get_sefaz_certificate_material', { target_company: companyId });
  if (!metadata) throw new Error('Certificado A1 ativo indisponível.');
  const cert = certificateFromPfx(metadata.certificate_base64, metadata.password);
  if (cert.cnpj !== metadata.cnpj) throw new Error('CNPJ do certificado diverge da empresa.');
  const testEndpoint = endpointFor(targetEnvironment);
  if (!testEndpoint) throw new Error('Endpoint SEFAZ do ambiente não configurado.');
  const soap = soapEnvelope(
    'nfeDistDFeInteresse',
    'http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe',
    makeDistributionRequest(metadata.cnpj, accessKey, targetEnvironment),
  );
  const response = await postSoap(
    testEndpoint,
    metadata.certificate_base64,
    metadata.password,
    soap,
  );
  const result = tagValue(response, 'retDistDFeInt') || response;
  const cStat = tagValue(result, 'cStat');
  return {
    resultCode: cStat,
    message: `mTLS e consulta autenticada pela SEFAZ. Código ${cStat}: ${tagValue(result, 'xMotivo').slice(0, 180)}`,
  };
}

function authorized(request) {
  const candidate = Buffer.from(request.headers.authorization || '');
  const expected = Buffer.from(`Bearer ${internalToken || ''}`);
  return (
    candidate.length === expected.length &&
    timingSafeEqual(candidate, expected) &&
    Boolean(internalToken)
  );
}
async function readBody(request) {
  let raw = '';
  for await (const part of request) {
    raw += part;
    if (raw.length > 256_000) throw new Error('Solicitação acima do limite.');
  }
  return raw ? JSON.parse(raw) : {};
}
function json(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

const server = http.createServer(async (request, response) => {
  if (!authorized(request)) return json(response, 401, { error: 'Não autorizado.' });
  try {
    const body = await readBody(request);
    if (request.method !== 'POST') return json(response, 405, { error: 'Método não permitido.' });
    if (request.url === '/connection-test')
      return json(
        response,
        200,
        await testConnection(
          String(body.companyId || ''),
          String(body.accessKey || ''),
          body.environment === 'production' ? 'production' : 'homologation',
        ),
      );
    if (request.url === '/process-job') {
      await processJob(String(body.jobId || ''));
      return json(response, 202, { accepted: true });
    }
    return json(response, 404, { error: 'Rota inexistente.' });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Falha fiscal não identificada.';
    return json(response, 422, { error: reason.slice(0, 260) });
  }
});

if (!supabaseUrl || !serviceKey || !internalToken)
  throw new Error('Configuração obrigatória do conector SEFAZ ausente.');
server.listen(port, host, () =>
  process.stdout.write(`SEFAZ connector listening on ${host}:${port}\n`),
);

async function pollQueue() {
  try {
    const jobs = await rpc('claim_due_sefaz_jobs');
    for (const job of jobs || [])
      processJob(job.id, true).catch(async (error) => {
        const latest = await rpc('read_sefaz_job', { target_job: job.id }).catch(() => null);
        const row = latest?.job;
        if (!row) return;
        const attempt = Number(row.attempts || 0) + 1;
        const exhausted = attempt >= Number(row.max_attempts || 6);
        const delay = retryDelay(attempt);
        await rpc('update_sefaz_job', {
          target_job: job.id,
          new_status: exhausted ? 'failed' : 'retry_wait',
          attempt_delta: 1,
          new_next_attempt: exhausted ? null : new Date(Date.now() + delay).toISOString(),
          new_result_code: '',
          new_protocol: '',
          new_error: error instanceof Error ? error.message.slice(0, 400) : 'Falha fiscal.',
          new_invoice_id: null,
        }).catch(() => {});
      });
    const events = await rpc('claim_due_sefaz_manifestations');
    for (const event of events || []) processConfirmation(event);
  } catch {
    // Poll failures stay out of logs because backend errors can contain request metadata.
  }
}
setInterval(pollQueue, 5000).unref();
pollQueue();
