/**
 * Generador autónomo de códigos QR ISO/IEC 18004 (modo Byte, nivel de corrección M, versiones
 * 1..12, hasta 287 bytes) como `<svg>` sin dependencias externas ni JS en cliente.
 * Pensado para mostrar la URI `otpauth://` en `/admin/invitacion`.
 */

interface VersionSpec {
  version: number;
  totalCodewords: number;
  ecPerBlock: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  alignments: readonly number[];
}

// ISO/IEC 18004 Table 9 (EC Level M) & Annex E (alignment pattern coordinates)
const VERSIONS: readonly VersionSpec[] = [
  {
    version: 1,
    totalCodewords: 26,
    ecPerBlock: 10,
    g1Blocks: 1,
    g1Data: 16,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [],
  },
  {
    version: 2,
    totalCodewords: 44,
    ecPerBlock: 16,
    g1Blocks: 1,
    g1Data: 28,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 18],
  },
  {
    version: 3,
    totalCodewords: 70,
    ecPerBlock: 26,
    g1Blocks: 1,
    g1Data: 44,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 22],
  },
  {
    version: 4,
    totalCodewords: 100,
    ecPerBlock: 18,
    g1Blocks: 2,
    g1Data: 32,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 26],
  },
  {
    version: 5,
    totalCodewords: 134,
    ecPerBlock: 24,
    g1Blocks: 2,
    g1Data: 43,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 30],
  },
  {
    version: 6,
    totalCodewords: 172,
    ecPerBlock: 16,
    g1Blocks: 4,
    g1Data: 27,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 34],
  },
  {
    version: 7,
    totalCodewords: 196,
    ecPerBlock: 18,
    g1Blocks: 4,
    g1Data: 31,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 22, 38],
  },
  {
    version: 8,
    totalCodewords: 242,
    ecPerBlock: 22,
    g1Blocks: 2,
    g1Data: 38,
    g2Blocks: 2,
    g2Data: 39,
    alignments: [6, 24, 42],
  },
  {
    version: 9,
    totalCodewords: 292,
    ecPerBlock: 22,
    g1Blocks: 3,
    g1Data: 36,
    g2Blocks: 2,
    g2Data: 37,
    alignments: [6, 26, 46],
  },
  {
    version: 10,
    totalCodewords: 346,
    ecPerBlock: 26,
    g1Blocks: 4,
    g1Data: 43,
    g2Blocks: 1,
    g2Data: 44,
    alignments: [6, 28, 50],
  },
  {
    version: 11,
    totalCodewords: 404,
    ecPerBlock: 30,
    g1Blocks: 1,
    g1Data: 50,
    g2Blocks: 4,
    g2Data: 51,
    alignments: [6, 30, 54],
  },
  {
    version: 12,
    totalCodewords: 466,
    ecPerBlock: 22,
    g1Blocks: 6,
    g1Data: 36,
    g2Blocks: 2,
    g2Data: 37,
    alignments: [6, 32, 58],
  },
];

// GF(256) con polinomio primitivo x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_EXP[i + 255] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i] ?? 1;
    for (let j = 0; j < poly.length; j++) {
      next[j] = (next[j] ?? 0) ^ (poly[j] ?? 0);
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(poly[j] ?? 0, factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i] ?? 0;
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      res[i + j] = (res[i + j] ?? 0) ^ gfMul(gen[j] ?? 0, coef);
    }
  }
  return res.subarray(data.length);
}

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSIONS) {
    const dataCodewords = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
    const headerBits = 4 + (spec.version >= 10 ? 16 : 8);
    const capacity = Math.floor((dataCodewords * 8 - headerBits) / 8);
    if (byteLength <= capacity) return spec;
  }
  throw new Error('Texto demasiado largo para el generador QR');
}

function encodeData(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataCodewords = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
  const totalBits = dataCodewords * 8;
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, spec.version >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  const terminator = Math.min(4, totalBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const out = new Uint8Array(dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) val = (val << 1) | (bits[i * 8 + b] ?? 0);
    out[i] = val;
  }
  let pad = 0;
  for (let i = bits.length / 8; i < dataCodewords; i++) {
    out[i] = pad++ % 2 === 0 ? 0xec : 0x11;
  }
  return out;
}

function interleaveCodewords(data: Uint8Array, spec: VersionSpec): number[] {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  const addBlock = (size: number) => {
    const block = data.subarray(offset, offset + size);
    offset += size;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, spec.ecPerBlock));
  };
  for (let i = 0; i < spec.g1Blocks; i++) addBlock(spec.g1Data);
  for (let i = 0; i < spec.g2Blocks; i++) addBlock(spec.g2Data);

  const result: number[] = [];
  const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) result.push(block[i] ?? 0);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const block of ecBlocks) {
      result.push(block[i] ?? 0);
    }
  }
  return result;
}

function buildMatrixBase(spec: VersionSpec): {
  size: number;
  modules: Uint8Array;
  reserved: Uint8Array;
} {
  const size = 17 + 4 * spec.version;
  const modules = new Uint8Array(size * size);
  const reserved = new Uint8Array(size * size);

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r * size + c] = dark ? 1 : 0;
    reserved[r * size + c] = 1;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inBox &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const pos = spec.alignments;
  for (const r of pos) {
    for (const c of pos) {
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFn(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    if (!reserved[6 * size + i]) setFn(6, i, dark);
    if (!reserved[i * size + 6]) setFn(i, 6, dark);
  }

  // Dark module
  setFn(4 * spec.version + 9, 8, true);

  // Reserve format info cells
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8 * size + i] = 1;
      reserved[i * size + 8] = 1;
    }
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8 * size + i] = 1;
    reserved[i * size + 8] = 1;
  }

  // Version info (version >= 7)
  if (spec.version >= 7) {
    let rem = spec.version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ (((rem >>> 11) & 1) * 0x1f25);
    const bits = (spec.version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, dark);
      setFn(b, a, dark);
    }
  }

  return { size, modules, reserved };
}

function placeCodewords(
  size: number,
  modules: Uint8Array,
  reserved: Uint8Array,
  codewords: readonly number[],
): void {
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let lr = 0; lr < 2; lr++) {
        const c = right - lr;
        if (reserved[r * size + c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          const cw = codewords[bitIdx >>> 3] ?? 0;
          dark = ((cw >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        modules[r * size + c] = dark ? 1 : 0;
      }
    }
    upward = !upward;
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function drawFormatBits(size: number, modules: Uint8Array, mask: number): void {
  // EC level M = 0b00
  const data = mask & 0x7;
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if ((rem >>> (i + 10)) & 1) rem ^= 0x537 << i;
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  for (let i = 0; i <= 5; i++) modules[8 * size + i] = (bits >>> i) & 1;
  modules[8 * size + 7] = (bits >>> 6) & 1;
  modules[8 * size + 8] = (bits >>> 7) & 1;
  modules[7 * size + 8] = (bits >>> 8) & 1;
  for (let i = 9; i < 15; i++) modules[(14 - i) * size + 8] = (bits >>> i) & 1;

  for (let i = 0; i < 8; i++) modules[(size - 1 - i) * size + 8] = (bits >>> i) & 1;
  for (let i = 8; i < 15; i++) modules[8 * size + (size - 15 + i)] = (bits >>> i) & 1;
}

function penaltyScore(size: number, modules: Uint8Array): number {
  let score = 0;
  const at = (r: number, c: number) => modules[r * size + c] ?? 0;

  // Rule 1: 5+ consecutive same-color modules
  for (let r = 0; r < size; r++) {
    let runH = 1;
    let runV = 1;
    for (let i = 1; i < size; i++) {
      if (at(r, i) === at(r, i - 1)) runH++;
      else {
        if (runH >= 5) score += 3 + (runH - 5);
        runH = 1;
      }
      if (at(i, r) === at(i - 1, r)) runV++;
      else {
        if (runV >= 5) score += 3 + (runV - 5);
        runV = 1;
      }
    }
    if (runH >= 5) score += 3 + (runH - 5);
    if (runV >= 5) score += 3 + (runV - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = at(r, c);
      if (color === at(r, c + 1) && color === at(r + 1, c) && color === at(r + 1, c + 1)) {
        score += 3;
      }
    }
  }

  // Rule 4: dark ratio
  let darkCount = 0;
  for (let i = 0; i < modules.length; i++) if (modules[i]) darkCount++;
  const percent = (darkCount * 100) / modules.length;
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

export function encodeQrMatrix(text: string): { size: number; modules: Uint8Array } {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const codewords = interleaveCodewords(encodeData(bytes, spec), spec);
  const base = buildMatrixBase(spec);
  placeCodewords(base.size, base.modules, base.reserved, codewords);

  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestModules = base.modules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Uint8Array(base.modules);
    for (let r = 0; r < base.size; r++) {
      for (let c = 0; c < base.size; c++) {
        const idx = r * base.size + c;
        if (!base.reserved[idx] && maskCondition(mask, r, c)) {
          candidate[idx] = candidate[idx] ? 0 : 1;
        }
      }
    }
    drawFormatBits(base.size, candidate, mask);
    const score = penaltyScore(base.size, candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestModules = candidate;
    }
  }
  void bestMask;
  return { size: base.size, modules: bestModules };
}

/** Devuelve un `<svg>` accesible y apto para CSP (sin scripts ni estilos en línea externos). */
export function renderQrSvg(
  text: string,
  { quietZone = 4, label = 'Código QR de configuración 2FA' } = {},
): string {
  const { size, modules } = encodeQrMatrix(text);
  const viewSize = size + quietZone * 2;
  const paths: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r * size + c]) {
        paths.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  const escapedLabel = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="220" height="220" role="img" aria-label="${escapedLabel}" shape-rendering="crispEdges"><rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/><path d="${paths.join('')}" fill="#000000"/></svg>`;
}
