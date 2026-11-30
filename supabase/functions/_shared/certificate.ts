import forge from 'npm:node-forge@1.3.1';

export function parsePkcs12(pfxBase64: string, password: string) {
  const der = forge.asn1.fromDer(forge.util.createBuffer(atob(pfxBase64)));
  const p12 = forge.pkcs12.pkcs12FromAsn1(der, false, password);
  const certBagType = forge.pki.oids.certBag;
  const cert = (p12.getBags({ bagType: certBagType })[certBagType] || []).find(
    (bag) => bag.cert,
  )?.cert;
  const key = [forge.pki.oids.pkcs8ShroudedKeyBag, forge.pki.oids.keyBag]
    .flatMap((bagType) => p12.getBags({ bagType })[bagType] || [])
    .find((bag) => bag.key)?.key;
  if (!cert || !key) throw new Error('Certificado ou chave privada ausente no arquivo.');
  const subject = cert.subject.attributes.map((attribute) => String(attribute.value)).join(' ');
  const cnpj = subject.match(/(?:^|\D)(\d{14})(?:\D|$)/)?.[1];
  if (!cnpj) throw new Error('Não foi possível identificar CNPJ titular no certificado.');
  const digest = forge.md.sha256.create();
  digest.update(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes());
  return {
    cnpj,
    validFrom: cert.validity.notBefore.toISOString(),
    expiresAt: cert.validity.notAfter.toISOString(),
    fingerprint: digest.digest().toHex(),
    certificatePem: forge.pki.certificateToPem(cert),
    privateKeyPem: forge.pki.privateKeyToPem(key),
  };
}
