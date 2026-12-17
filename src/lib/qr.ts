export type QrLevel = "L" | "M" | "Q" | "H";
export type QrMatrix = {
  version: number;
  size: number;
  level: QrLevel;
  modules: boolean[][];
};

type BlockGroup = { count: number; total: number; data: number };
const BLOCKS: Record<number, Record<QrLevel, BlockGroup[]>> = {
  1: {
    L: [{ count: 1, total: 26, data: 19 }],
    M: [{ count: 1, total: 26, data: 16 }],
    Q: [{ count: 1, total: 26, data: 13 }],
    H: [{ count: 1, total: 26, data: 9 }],
  },
  2: {
    L: [{ count: 1, total: 44, data: 34 }],
    M: [{ count: 1, total: 44, data: 28 }],
    Q: [{ count: 1, total: 44, data: 22 }],
    H: [{ count: 1, total: 44, data: 16 }],
  },
  3: {
    L: [{ count: 1, total: 70, data: 55 }],
    M: [{ count: 1, total: 70, data: 44 }],
    Q: [{ count: 2, total: 35, data: 17 }],
    H: [{ count: 2, total: 35, data: 13 }],
  },
  4: {
    L: [{ count: 1, total: 100, data: 80 }],
    M: [{ count: 2, total: 50, data: 32 }],
    Q: [{ count: 2, total: 50, data: 24 }],
    H: [{ count: 4, total: 25, data: 9 }],
  },
  5: {
    L: [{ count: 1, total: 134, data: 108 }],
    M: [{ count: 2, total: 67, data: 43 }],
    Q: [
      { count: 2, total: 33, data: 15 },
      { count: 2, total: 34, data: 16 },
    ],
    H: [
      { count: 2, total: 33, data: 11 },
      { count: 2, total: 34, data: 12 },
    ],
  },
};
const EC_BITS: Record<QrLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };
const ALIGNMENT: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
};

const exp = new Uint8Array(512);
const log = new Uint8Array(256);
let gf = 1;
for (let i = 0; i < 255; i++) {
  exp[i] = gf;
  log[gf] = i;
  gf <<= 1;
  if (gf & 0x100) gf ^= 0x11d;
}
for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
function mul(a: number, b: number): number {
  return a && b ? exp[log[a] + log[b]] : 0;
}
function reedSolomon(data: number[], degree: number): number[] {
  let generator = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(generator.length + 1).fill(0);
    for (let j = 0; j < generator.length; j++) {
      next[j] ^= generator[j];
      next[j + 1] ^= mul(generator[j], exp[i]);
    }
    generator = next;
  }
  const result = [...data, ...new Array(degree).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = result[i];
    if (factor)
      for (let j = 0; j < generator.length; j++)
        result[i + j] ^= mul(generator[j], factor);
  }
  return result.slice(data.length);
}
function pushBits(bits: number[], value: number, length: number) {
  for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
}
function makeCodewords(value: string, version: number, level: QrLevel): number[] {
  const bytes = Array.from(new TextEncoder().encode(value));
  const groups = BLOCKS[version][level];
  const capacity = groups.reduce((sum, group) => sum + group.count * group.data, 0);
  if (bytes.length > capacity - 2)
    throw new Error(
      `This QR template supports up to ${capacity - 2} UTF-8 bytes at ${level} correction.`,
    );
  const bits: number[] = [];
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, 8);
  for (const byte of bytes) pushBits(bits, byte, 8);
  const maxBits = capacity * 8;
  pushBits(bits, 0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8)
    data.push(bits.slice(i, i + 8).reduce((n, bit) => (n << 1) | bit, 0));
  for (let pad = 0; data.length < capacity; pad++)
    data.push(pad % 2 === 0 ? 0xec : 0x11);
  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (const group of groups)
    for (let i = 0; i < group.count; i++) {
      const block = data.slice(offset, offset + group.data);
      offset += group.data;
      dataBlocks.push(block);
      eccBlocks.push(reedSolomon(block, group.total - group.data));
    }
  const result: number[] = [];
  const maxData = Math.max(...dataBlocks.map((block) => block.length));
  const maxEcc = Math.max(...eccBlocks.map((block) => block.length));
  for (let i = 0; i < maxData; i++)
    for (const block of dataBlocks) if (i < block.length) result.push(block[i]);
  for (let i = 0; i < maxEcc; i++)
    for (const block of eccBlocks) if (i < block.length) result.push(block[i]);
  return result;
}
function maskBit(mask: number, row: number, col: number) {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}
function bch(value: number, polynomial: number) {
  let shifted = value;
  const degree = 31 - Math.clz32(polynomial);
  while (31 - Math.clz32(shifted) >= degree)
    shifted ^= polynomial << (31 - Math.clz32(shifted) - degree);
  return shifted;
}
function formatBits(level: QrLevel, mask: number) {
  const data = (EC_BITS[level] << 3) | mask;
  return ((data << 10) | bch(data << 10, 0x537)) ^ 0x5412;
}
function penalty(matrix: boolean[][]) {
  const n = matrix.length;
  let score = 0;
  const linePenalty = (line: boolean[]) => {
    let run = 1;
    let points = 0;
    for (let i = 1; i < line.length; i++) {
      if (line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) points += 3 + run - 5;
        run = 1;
      }
    }
    if (run >= 5) points += 3 + run - 5;
    const s = line.map((v) => (v ? "1" : "0")).join("");
    for (let i = 0; i <= s.length - 11; i++)
      if (s.slice(i, i + 11) === "10111010000" || s.slice(i, i + 11) === "00001011101")
        points += 40;
    return points;
  };
  for (let r = 0; r < n; r++) score += linePenalty(matrix[r]);
  for (let c = 0; c < n; c++) score += linePenalty(matrix.map((row) => row[c]));
  for (let r = 0; r < n - 1; r++)
    for (let c = 0; c < n - 1; c++) {
      const v = matrix[r][c];
      if (
        matrix[r][c + 1] === v &&
        matrix[r + 1][c] === v &&
        matrix[r + 1][c + 1] === v
      )
        score += 3;
    }
  const dark = matrix.flat().filter(Boolean).length;
  score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return score;
}
function buildMatrix(
  codewords: number[],
  version: number,
  level: QrLevel,
  mask: number,
) {
  const size = 17 + version * 4;
  const matrix: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array(size).fill(null),
  );
  const set = (r: number, c: number, value: boolean) => {
    if (r >= 0 && c >= 0 && r < size && c < size) matrix[r][c] = value;
  };
  const finder = (row: number, col: number) => {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        const rr = row + r,
          cc = col + c;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inside &&
          (r === 0 ||
            r === 6 ||
            c === 0 ||
            c === 6 ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        set(rr, cc, dark);
      }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const r of ALIGNMENT[version])
    for (const c of ALIGNMENT[version]) {
      if (
        (r === 6 && c === 6) ||
        (r === 6 && c === size - 7) ||
        (r === size - 7 && c === 6)
      )
        continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          set(r + dy, c + dx, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  const f = formatBits(level, mask);
  for (let i = 0; i <= 5; i++) set(i, 8, ((f >>> i) & 1) !== 0);
  set(7, 8, ((f >>> 6) & 1) !== 0);
  set(8, 8, ((f >>> 7) & 1) !== 0);
  set(8, 7, ((f >>> 8) & 1) !== 0);
  for (let i = 9; i < 15; i++) set(8, 14 - i, ((f >>> i) & 1) !== 0);
  for (let i = 0; i < 8; i++) set(8, size - 1 - i, ((f >>> i) & 1) !== 0);
  for (let i = 8; i < 15; i++) set(size - 15 + i, 8, ((f >>> i) & 1) !== 0);
  set(size - 8, 8, true);
  const bits = codewords.flatMap((byte) =>
    Array.from({ length: 8 }, (_, i) => (byte >>> (7 - i)) & 1),
  );
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vert = 0; vert < size; vert++) {
      const row = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        if (matrix[row][col] !== null) continue;
        const bit = bitIndex < bits.length ? bits[bitIndex++] === 1 : false;
        matrix[row][col] = bit !== maskBit(mask, row, col);
      }
    }
    upward = !upward;
  }
  return matrix.map((row) => row.map((v) => v === true));
}
export function encodeQr(value: string, level: QrLevel = "M"): QrMatrix {
  if (typeof value !== "string" || !value.length)
    throw new Error("Enter content for the QR code.");
  if (!(level in BLOCKS[1]))
    throw new Error("Choose a valid QR error-correction level.");
  const bytes = new TextEncoder().encode(value).length;
  let version = 0;
  for (let candidate = 1; candidate <= 5; candidate++) {
    const capacity = BLOCKS[candidate][level].reduce(
      (sum, group) => sum + group.count * group.data,
      0,
    );
    if (bytes <= capacity - 2) {
      version = candidate;
      break;
    }
  }
  if (!version) {
    const maximum =
      Math.max(
        ...Object.values(BLOCKS).map((groups) =>
          groups[level].reduce((sum, group) => sum + group.count * group.data, 0),
        ),
      ) - 2;
    throw new Error(
      `This QR encoder supports up to ${maximum} UTF-8 bytes at ${level} correction. Use shorter content.`,
    );
  }
  const codewords = makeCodewords(value, version, level);
  let best: boolean[][] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = buildMatrix(codewords, version, level, mask);
    const score = penalty(candidate);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  if (!best) throw new Error("QR generation failed.");
  return { version, size: best.length, level, modules: best };
}
export function qrSvg(
  matrix: QrMatrix,
  options: {
    foreground?: string;
    background?: string;
    quietZone?: number;
    dot?: "square" | "rounded" | "dots";
    cornerPattern?: "square" | "rounded" | "dots";
    cornerColor?: string;
    logoDataUrl?: string;
    logoScale?: number;
  } = {},
) {
  const quiet = Math.max(2, Math.min(8, Math.round(options.quietZone ?? 4)));
  const size = matrix.size + quiet * 2;
  const fg = safeColor(options.foreground, "#111827");
  const bg = safeColor(options.background, "#ffffff");
  const corner = safeColor(options.cornerColor, fg);
  if (
    contrastRatio(fg, bg) < 4.5 ||
    contrastRatio(corner, bg) < 4.5 ||
    relativeLuminance(bg) <= relativeLuminance(fg) ||
    relativeLuminance(bg) <= relativeLuminance(corner)
  )
    throw new Error(
      "QR modules must be darker than the background and maintain at least 4.5:1 contrast.",
    );
  const dot = options.dot ?? "square";
  const cornerPattern = options.cornerPattern ?? "square";
  if (
    !["square", "rounded", "dots"].includes(dot) ||
    !["square", "rounded", "dots"].includes(cornerPattern)
  )
    throw new Error("Choose a supported QR module pattern.");
  const paths: string[] = [];
  const inFinder = (r: number, c: number) =>
    (r < 7 && c < 7) ||
    (r < 7 && c >= matrix.size - 7) ||
    (r >= matrix.size - 7 && c < 7);
  const ordinary: string[] = [];
  const corners: string[] = [];
  matrix.modules.forEach((row, r) =>
    row.forEach((on, c) => {
      if (!on) return;
      const x = c + quiet,
        y = r + quiet;
      let shape = "";
      const isCorner = inFinder(r, c);
      const pattern = isCorner ? cornerPattern : dot;
      if (pattern === "dots")
        shape = `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.43"/>`;
      else if (pattern === "rounded")
        shape = `<rect x="${x + 0.04}" y="${y + 0.04}" width="0.92" height="0.92" rx="0.22"/>`;
      else shape = `<rect x="${x}" y="${y}" width="1" height="1"/>`;
      (isCorner ? corners : ordinary).push(shape);
    }),
  );
  const logoScale = options.logoScale ?? 0;
  if (!Number.isFinite(logoScale) || logoScale < 0 || logoScale > 0.12)
    throw new Error("QR logo size must be between 0% and 12%.");
  if (
    options.logoDataUrl &&
    (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{1,200000}$/.test(
      options.logoDataUrl,
    ) ||
      logoScale <= 0)
  )
    throw new Error("Choose a valid PNG, JPEG or WebP logo image.");
  if (options.logoDataUrl && matrix.level !== "H")
    throw new Error("Use high error correction when placing a logo in the QR code.");
  const logo = options.logoDataUrl
    ? `<rect x="${size / 2 - (size * logoScale) / 2 - 0.5}" y="${size / 2 - (size * logoScale) / 2 - 0.5}" width="${size * logoScale + 1}" height="${size * logoScale + 1}" rx="1" fill="${bg}"/><image href="${options.logoDataUrl}" x="${size / 2 - (size * logoScale) / 2}" y="${size / 2 - (size * logoScale) / 2}" width="${size * logoScale}" height="${size * logoScale}" preserveAspectRatio="xMidYMid meet"/>`
    : "";
  paths.push(`<g fill="${fg}">${ordinary.join("")}</g>`);
  if (corners.length) paths.push(`<g fill="${corner}">${corners.join("")}</g>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 16}" height="${size * 16}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${bg}"/>${paths.join("")}${logo}</svg>`;
}
function safeColor(value: string | undefined, fallback: string): string {
  if (value === undefined) return fallback;
  if (!/^#[0-9a-fA-F]{6}$/.test(value))
    throw new Error("QR colors must use six-digit hexadecimal notation.");
  return value.toLowerCase();
}
function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5]
    .map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((channel) =>
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    );
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrastRatio(first: string, second: string): number {
  const values = [relativeLuminance(first), relativeLuminance(second)].sort(
    (a, b) => b - a,
  );
  return (values[0] + 0.05) / (values[1] + 0.05);
}
