const windows1252Bytes = new Map(
  [
    0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039,
    0x152, 0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc,
    0x2122, 0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178,
  ].map((codePoint, index) => [String.fromCodePoint(codePoint), index + 0x80]),
);

const decoder = new TextDecoder('utf-8', { fatal: true });

function decodeWindows1252Layer(value) {
  const bytes = [];
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    const byte = windows1252Bytes.get(character) ?? codePoint;
    if (byte > 0xff) return null;
    bytes.push(byte);
  }
  try {
    return decoder.decode(new Uint8Array(bytes));
  } catch {
    return null;
  }
}

export function repairMojibake(value) {
  if (typeof value !== 'string' || !/[\u00c2\u00c3\u00e2\u0192]/.test(value)) return value;

  let repaired = value;
  for (let pass = 0; pass < 2; pass++) {
    const decoded = decodeWindows1252Layer(repaired);
    if (!decoded || decoded === repaired) break;
    repaired = decoded;
  }
  return repaired;
}
