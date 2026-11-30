import forge from 'node-forge';

export function certificateFromPfx(base64, password) {
  const binary = Buffer.from(String(base64 || ''), 'base64').toString('binary');
  const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binary));
  const p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password);
  const certBagType = forge.pki.oids.certBag;
  const certificate = (p12.getBags({ bagType: certBagType })[certBagType] || []).find(
    (bag) => bag.cert,
  )?.cert;
  const keyBagTypes = [forge.pki.oids.pkcs8ShroudedKeyBag, forge.pki.oids.keyBag];
  const privateKey = keyBagTypes
    .flatMap((bagType) => p12.getBags({ bagType })[bagType] || [])
    .find((bag) => bag.key)?.key;
  if (!certificate || !privateKey) throw new Error('Certificado A1 inválido.');
  const subject = certificate.subject.attributes
    .map((attribute) => String(attribute.value))
    .join(' ');
  const cnpj = subject.match(/(?:^|\D)(\d{14})(?:\D|$)/)?.[1];
  const digest = forge.md.sha256.create();
  digest.update(forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes());
  return {
    cnpj,
    certificatePem: forge.pki.certificateToPem(certificate),
    privateKeyPem: forge.pki.privateKeyToPem(privateKey),
    fingerprint: digest.digest().toHex(),
    validFrom: certificate.validity.notBefore,
    expiresAt: certificate.validity.notAfter,
  };
}
