import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import forge from 'node-forge';
import { certificateFromPfx } from './certificate.mjs';
import { signManifestationEvent, verifySignedManifestation } from './manifestation.mjs';
import {
  decodedDocuments,
  makeDistributionRequest,
  retryDelay,
  soapEnvelope,
  tagValue,
  validateAccessKey,
} from './protocol.mjs';

const validKey = '35261198765432000199550010000001231111111110';

function syntheticPfx(password, expiresAt = new Date(Date.now() + 86_400_000)) {
  const keys = forge.pki.rsa.generateKeyPair({ bits: 1024 });
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = keys.publicKey;
  certificate.serialNumber = '01';
  certificate.validity.notBefore = new Date(Date.now() - 86_400_000);
  certificate.validity.notAfter = expiresAt;
  const subject = [
    { name: 'commonName', value: 'Synthetic test certificate' },
    { name: 'serialNumber', value: '12345678000195' },
  ];
  certificate.setSubject(subject);
  certificate.setIssuer(subject);
  certificate.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [certificate], password, {
    algorithm: '3des',
  });
  return {
    pfx: Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary').toString('base64'),
    certificatePem: forge.pki.certificateToPem(certificate),
  };
}

test('validates synthetic A1 PKCS#12 password, CNPJ, validity and metadata', () => {
  const password = 'synthetic-only';
  const fixture = syntheticPfx(password);
  const certificate = certificateFromPfx(fixture.pfx, password);
  assert.equal(certificate.cnpj, '12345678000195');
  assert.ok(certificate.privateKeyPem.includes('PRIVATE KEY'));
  assert.equal(certificate.fingerprint.length, 64);
  assert.ok(certificate.expiresAt > new Date());
  assert.throws(() => certificateFromPfx(fixture.pfx, 'wrong-password'));
  assert.throws(() => certificateFromPfx('bm90LWEtdmFsaWQtcGZ4', password));
});

test('signs recipient events with the synthetic A1 and verifies the XML signature', () => {
  const password = 'synthetic-only';
  const fixture = syntheticPfx(password);
  const signed = signManifestationEvent(
    validKey,
    '12345678000195',
    fixture.pfx,
    password,
    'science',
    'homologation',
    new Date('2026-11-30T15:00:00.000Z'),
  );
  assert.match(signed, /<tpEvento>210210<\/tpEvento>/);
  assert.match(signed, /<tpAmb>2<\/tpAmb>/);
  assert.equal(verifySignedManifestation(signed, fixture.certificatePem), true);
  const tampered = signed.replace('<tpEvento>210210</tpEvento>', '<tpEvento>210200</tpEvento>');
  assert.equal(verifySignedManifestation(tampered, fixture.certificatePem), false);
  assert.throws(() =>
    signManifestationEvent(validKey, '12345678000195', fixture.pfx, password, 'unknown'),
  );
});

test('validates key length and check digit before distribution requests', () => {
  assert.equal(validateAccessKey(validKey), true);
  assert.equal(validateAccessKey(`${validKey.slice(0, -1)}1`), false);
  assert.equal(validateAccessKey(validKey.slice(1)), false);
  assert.throws(
    () => makeDistributionRequest('12345678000195', `${validKey.slice(0, -1)}1`),
    /Chave/,
  );
});

test('builds environment-specific request and safely wraps SOAP payload', () => {
  const homologation = makeDistributionRequest('12345678000195', validKey);
  const production = makeDistributionRequest('12345678000195', validKey, 'production');
  assert.match(homologation, /<tpAmb>2<\/tpAmb>/);
  assert.match(production, /<tpAmb>1<\/tpAmb>/);
  assert.match(
    soapEnvelope('operation', 'urn:test', '<a>ok</a>'),
    /<nfeDadosMsg><a>ok<\/a><\/nfeDadosMsg>/,
  );
});

test('reads namespaced SOAP tags and decodes compressed documents', () => {
  assert.equal(tagValue('<s:root xmlns:s="urn:s"><s:cStat>137</s:cStat></s:root>', 'cStat'), '137');
  const encoded = gzipSync(Buffer.from('<resNFe/>')).toString('base64');
  assert.deepEqual(decodedDocuments(`<docZip>${encoded}</docZip>`), ['<resNFe/>']);
  assert.throws(() => decodedDocuments('<docZip>not-gzip</docZip>'), /compactado/);
});

test('bounds exponential retry delays', () => {
  assert.equal(retryDelay(1), 30_000);
  assert.equal(retryDelay(2), 60_000);
  assert.equal(retryDelay(100), 30 * 60_000);
});
