import forge from 'node-forge';
import { SignedXml } from 'xml-crypto';
import { DOMParser } from '@xmldom/xmldom';
import { certificateFromPfx } from './certificate.mjs';
import { validateAccessKey } from './protocol.mjs';

export function signManifestationEvent(
  key,
  cnpj,
  pfxBase64,
  password,
  eventType,
  targetEnvironment = 'homologation',
  now = new Date(),
) {
  if (!validateAccessKey(key)) throw new Error('Chave de acesso inválida.');
  if (!/^\d{14}$/.test(String(cnpj || ''))) throw new Error('CNPJ destinatário inválido.');
  if (!['science', 'confirmation'].includes(eventType))
    throw new Error('Evento fiscal não autorizado.');
  const material = certificateFromPfx(pfxBase64, password);
  const tpAmb = targetEnvironment === 'production' ? '1' : '2';
  const instant = now.toISOString();
  const batchId = String(Date.now()).slice(-15).padStart(15, '0');
  const eventCode = eventType === 'science' ? '210210' : '210200';
  const description = eventType === 'science' ? 'Ciencia da Operacao' : 'Confirmacao da Operacao';
  const event = `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${batchId}</idLote><evento versao="1.00"><infEvento Id="ID${eventCode}${key}01"><cOrgao>91</cOrgao><tpAmb>${tpAmb}</tpAmb><CNPJ>${cnpj}</CNPJ><chNFe>${key}</chNFe><dhEvento>${instant}</dhEvento><tpEvento>${eventCode}</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>${description}</descEvento></detEvento></infEvento></evento></envEvento>`;
  const certificateBase64 = material.certificatePem
    .replace(/-----[^-]+-----/g, '')
    .replace(/\s/g, '');
  const signature = new SignedXml({
    privateKey: material.privateKeyPem,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
    getKeyInfoContent: () =>
      `<X509Data><X509Certificate>${certificateBase64}</X509Certificate></X509Data>`,
  });
  signature.addReference({
    xpath: "//*[local-name(.)='infEvento']",
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/2001/10/xml-exc-c14n#',
    ],
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
  });
  signature.computeSignature(event, {
    location: { reference: "//*[local-name(.)='evento']", action: 'append' },
  });
  material.privateKeyPem = '';
  return signature.getSignedXml();
}

export function verifySignedManifestation(signedXml, certificatePem) {
  const errors = [];
  const document = new DOMParser({
    onError: (level, message) => {
      if (level === 'error' || level === 'fatalError') errors.push(message);
    },
  }).parseFromString(signedXml, 'application/xml');
  if (errors.length) return false;
  const signatureNode = document
    .getElementsByTagNameNS('http://www.w3.org/2000/09/xmldsig#', 'Signature')
    .item(0);
  if (!signatureNode) return false;
  const verifier = new SignedXml({ publicCert: certificatePem });
  verifier.loadSignature(signatureNode);
  return verifier.checkSignature(signedXml);
}
