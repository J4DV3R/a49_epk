/** Lector mínimo de ZIP para los tests: nombre, tamaño, CRC y datos de cada entrada. */
export interface ReadZipEntry {
  name: string;
  size: number;
  crc: number;
  data: Uint8Array;
}

export function readZip(zip: Uint8Array): ReadZipEntry[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const check = (at: number, signature: number) => {
    if (view.getUint32(at, true) !== signature) throw new Error(`Firma ZIP incorrecta en ${at}`);
  };
  const end = zip.length - 22;
  check(end, 0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries: ReadZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    check(at, 0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength));
    check(offset, 0x04034b50);
    const start = offset + 30 + view.getUint16(offset + 26, true);
    entries.push({ name, size, crc, data: zip.subarray(start, start + size) });
    at += 46 + nameLength;
  }
  return entries;
}
