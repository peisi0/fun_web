// Pure TypeScript RFC 9639 Lossless FLAC Encoder (16-bit & 24-bit)

class BitWriter {
  private buf: Uint8Array;
  private bytePos = 0;
  private bitPos = 0; // 0..7 bits used in current byte

  constructor(initialCapacity = 65536) {
    this.buf = new Uint8Array(initialCapacity);
  }

  private ensureBytes(extra: number) {
    const needed = this.bytePos + extra + 4;
    if (needed <= this.buf.length) return;
    let nextLen = this.buf.length * 2;
    while (nextLen < needed) nextLen *= 2;
    const next = new Uint8Array(nextLen);
    next.set(this.buf.subarray(0, this.bytePos + (this.bitPos > 0 ? 1 : 0)));
    this.buf = next;
  }

  writeBits(value: number, numBits: number) {
    if (numBits <= 0) return;
    this.ensureBytes(Math.ceil(numBits / 8) + 2);
    // Use BigInt only when numBits > 31 to avoid JS 32-bit shift truncation
    if (numBits > 30) {
      let rem = numBits;
      const hiBits = numBits - 24;
      const hiVal = Math.floor(value / 16777216);
      this.writeBits(hiVal, hiBits);
      rem = 24;
      this.writeBits(value >>> 0, rem);
      return;
    }

    let remaining = numBits;
    while (remaining > 0) {
      const space = 8 - this.bitPos;
      const take = Math.min(space, remaining);
      const shift = remaining - take;
      const mask = (1 << take) - 1;
      const bits = (value >>> shift) & mask;
      this.buf[this.bytePos] |= bits << (space - take);
      this.bitPos += take;
      if (this.bitPos === 8) {
        this.bitPos = 0;
        this.bytePos++;
      }
      remaining -= take;
    }
  }

  writeSignedBits(value: number, numBits: number) {
    if (numBits <= 30) {
      const mask = (1 << numBits) - 1;
      this.writeBits(value & mask, numBits);
    } else {
      const mask = (1n << BigInt(numBits)) - 1n;
      const v = BigInt.asUintN(numBits, BigInt(Math.trunc(value)) & mask);
      const hi = Number(v >> 16n);
      const lo = Number(v & 0xffffn);
      this.writeBits(hi, numBits - 16);
      this.writeBits(lo, 16);
    }
  }

  writeUnaryZerosThenOne(zeros: number) {
    // Write `zeros` 0 bits followed by a single 1 bit
    let z = zeros;
    while (z >= 24) {
      this.writeBits(0, 24);
      z -= 24;
    }
    if (z > 0) {
      this.writeBits(0, z);
    }
    this.writeBits(1, 1);
  }

  writeBytes(bytes: Uint8Array) {
    this.alignToByte();
    this.ensureBytes(bytes.length);
    this.buf.set(bytes, this.bytePos);
    this.bytePos += bytes.length;
  }

  alignToByte() {
    if (this.bitPos > 0) {
      this.bitPos = 0;
      this.bytePos++;
    }
  }

  getByteLength(): number {
    return this.bytePos + (this.bitPos > 0 ? 1 : 0);
  }

  getBytesSlice(start: number, end: number): Uint8Array {
    return this.buf.subarray(start, end);
  }

  toUint8Array(): Uint8Array {
    this.alignToByte();
    return this.buf.slice(0, this.bytePos);
  }
}

function crc8Flac(data: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let b = 0; b < 8; b++) {
      if ((crc & 0x80) !== 0) {
        crc = ((crc << 1) ^ 0x07) & 0xff;
      } else {
        crc = (crc << 1) & 0xff;
      }
    }
  }
  return crc;
}

function crc16Flac(data: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i] << 8;
    for (let b = 0; b < 8; b++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x8005) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

function encodeUtf8Number(n: number): number[] {
  if (n < 0x80) return [n];
  if (n < 0x800) return [0xc0 | (n >> 6), 0x80 | (n & 0x3f)];
  if (n < 0x10000) return [0xe0 | (n >> 12), 0x80 | ((n >> 6) & 0x3f), 0x80 | (n & 0x3f)];
  if (n < 0x200000) {
    return [
      0xf0 | (n >> 18),
      0x80 | ((n >> 12) & 0x3f),
      0x80 | ((n >> 6) & 0x3f),
      0x80 | (n & 0x3f),
    ];
  }
  return [
    0xf8 | Math.floor(n / 16777216),
    0x80 | ((n >> 18) & 0x3f),
    0x80 | ((n >> 12) & 0x3f),
    0x80 | ((n >> 6) & 0x3f),
    0x80 | (n & 0x3f),
  ];
}

function sampleRateCode(sr: number): { code: number; extraBytes: number[] } {
  switch (sr) {
    case 88200:
      return { code: 1, extraBytes: [] };
    case 176400:
      return { code: 2, extraBytes: [] };
    case 192000:
      return { code: 3, extraBytes: [] };
    case 8000:
      return { code: 4, extraBytes: [] };
    case 16000:
      return { code: 5, extraBytes: [] };
    case 22050:
      return { code: 6, extraBytes: [] };
    case 24000:
      return { code: 7, extraBytes: [] };
    case 32000:
      return { code: 8, extraBytes: [] };
    case 44100:
      return { code: 9, extraBytes: [] };
    case 48000:
      return { code: 10, extraBytes: [] };
    case 96000:
      return { code: 11, extraBytes: [] };
    default:
      if (sr % 10 === 0 && sr / 10 < 65536) {
        const v = sr / 10;
        return { code: 14, extraBytes: [(v >> 8) & 0xff, v & 0xff] };
      }
      return { code: 13, extraBytes: [(sr >> 8) & 0xff, sr & 0xff] };
  }
}

function encodeSubframe(
  writer: BitWriter,
  samples: Int32Array,
  bps: number
) {
  const n = samples.length;

  // 1. Check if constant
  let isConstant = true;
  const first = samples[0];
  for (let i = 1; i < n; i++) {
    if (samples[i] !== first) {
      isConstant = false;
      break;
    }
  }
  if (isConstant) {
    writer.writeBits(0x00, 8); // SUBFRAME_CONSTANT, 0 wasted bits
    writer.writeSignedBits(first, bps);
    return;
  }

  // 2. Try FIXED LPC orders 0, 1, 2 with Rice coding (partition order 0)
  // Pick the best order if it beats verbatim size!
  const verbatimBits = 8 + n * bps;
  let bestOrder = -1;
  let bestRiceK = 0;
  let bestBits = verbatimBits;
  let bestResiduals: Int32Array | null = null;

  for (let order = 0; order <= 2; order++) {
    if (n <= order) continue;
    const resCount = n - order;
    const residuals = new Int32Array(resCount);
    let absSum = 0;
    let maxAbs = 0;

    for (let i = order; i < n; i++) {
      let pred = 0;
      if (order === 1) pred = samples[i - 1];
      else if (order === 2) pred = 2 * samples[i - 1] - samples[i - 2];
      const r = samples[i] - pred;
      residuals[i - order] = r;
      const a = Math.abs(r);
      absSum += a;
      if (a > maxAbs) maxAbs = a;
    }

    // Avoid huge unary runs if signal has sudden extreme spikes
    const meanAbs = absSum / Math.max(1, resCount);
    let k = 0;
    if (meanAbs > 1) {
      k = Math.max(0, Math.min(14, Math.floor(Math.log2(meanAbs))));
    }
    // Ensure max quotient <= 64 so unary run is compact and fast
    if ((maxAbs * 2) >> k > 96) {
      continue;
    }

    let totalBits = 8 + order * bps + 2 + 4 + 4; // header + warmup + rice method + partOrder + param
    for (let i = 0; i < resCount; i++) {
      const r = residuals[i];
      const u = r >= 0 ? r * 2 : -r * 2 - 1;
      const q = Math.floor(u / (1 << k));
      totalBits += q + 1 + k;
    }

    if (totalBits < bestBits) {
      bestBits = totalBits;
      bestOrder = order;
      bestRiceK = k;
      bestResiduals = residuals;
    }
  }

  if (bestOrder >= 0 && bestResiduals !== null) {
    // SUBFRAME_FIXED: 0 | (0b001000 | order) << 1 | 0
    writer.writeBits((0x08 | bestOrder) << 1, 8);
    for (let i = 0; i < bestOrder; i++) {
      writer.writeSignedBits(samples[i], bps);
    }
    // Residual coding method 00 (4-bit rice parameter) + partition order 0 (4 bits) + rice param (4 bits)
    writer.writeBits(0, 2);
    writer.writeBits(0, 4);
    writer.writeBits(bestRiceK, 4);

    const kMask = (1 << bestRiceK) - 1;
    for (let i = 0; i < bestResiduals.length; i++) {
      const r = bestResiduals[i];
      const u = r >= 0 ? r * 2 : -r * 2 - 1;
      const q = Math.floor(u / (1 << bestRiceK));
      writer.writeUnaryZerosThenOne(q);
      if (bestRiceK > 0) {
        writer.writeBits(u & kMask, bestRiceK);
      }
    }
    return;
  }

  // 3. Fallback: SUBFRAME_VERBATIM (100% lossless regardless of content)
  writer.writeBits(0x02, 8);
  for (let i = 0; i < n; i++) {
    writer.writeSignedBits(samples[i], bps);
  }
}

export function encodeFlac(
  channels: Float32Array[],
  sampleRate: number,
  bitDepth: 16 | 24
): Uint8Array {
  const numChannels = Math.max(1, Math.min(8, channels.length));
  const totalSamples = channels.length > 0 ? channels[0].length : 0;
  const maxBlockSize = 4096;
  const minBlockSize = Math.min(maxBlockSize, Math.max(16, totalSamples));

  const writer = new BitWriter(Math.max(65536, totalSamples * numChannels * (bitDepth / 8)));

  // Magic "fLaC"
  writer.writeBytes(new Uint8Array([0x66, 0x4c, 0x61, 0x43]));

  // Metadata block header: lastMetadataBlock=1, type=0 (STREAMINFO), length=34
  writer.writeBits(1, 1);
  writer.writeBits(0, 7);
  writer.writeBits(34, 24);

  // STREAMINFO (34 bytes)
  writer.writeBits(minBlockSize, 16);
  writer.writeBits(maxBlockSize, 16);
  writer.writeBits(0, 24); // minFrameSize unknown
  writer.writeBits(0, 24); // maxFrameSize unknown
  writer.writeBits(sampleRate, 20);
  writer.writeBits(numChannels - 1, 3);
  writer.writeBits(bitDepth - 1, 5);
  // 36-bit totalSamples
  const hiSamples = Math.floor(totalSamples / 4294967296);
  const loSamples = totalSamples >>> 0;
  writer.writeBits(hiSamples, 4);
  writer.writeBits(loSamples, 32);
  // 16-byte MD5 signature (all zeros = unset)
  writer.writeBytes(new Uint8Array(16));

  const srInfo = sampleRateCode(sampleRate);
  const bpsCode = bitDepth === 16 ? 4 : 6;
  const scale = bitDepth === 16 ? 32767 : 8388607;
  const minInt = bitDepth === 16 ? -32768 : -8388608;
  const maxInt = bitDepth === 16 ? 32767 : 8388607;

  let offset = 0;
  let frameIdx = 0;

  while (offset < totalSamples || (totalSamples === 0 && frameIdx === 0)) {
    const blockSize = Math.min(maxBlockSize, totalSamples - offset);
    const frameStartByte = writer.getByteLength();

    // Frame header sync 0x3FFE + reserved 0 + blocking strategy 0 (fixed)
    writer.writeBits(0x3ffe, 14);
    writer.writeBits(0, 1);
    writer.writeBits(0, 1);

    // Block size code
    let blockCode = 7; // 16-bit (blockSize - 1) at end of header
    if (blockSize === 4096) blockCode = 12;
    else if (blockSize === 2048) blockCode = 11;
    else if (blockSize === 1024) blockCode = 10;
    else if (blockSize === 512) blockCode = 9;
    else if (blockSize === 256) blockCode = 8;
    else if (blockSize === 192) blockCode = 1;

    writer.writeBits(blockCode, 4);
    writer.writeBits(srInfo.code, 4);
    writer.writeBits(numChannels - 1, 4);
    writer.writeBits(bpsCode, 3);
    writer.writeBits(0, 1); // reserved

    // UTF-8 coded frame index
    const utf8 = encodeUtf8Number(frameIdx);
    for (const b of utf8) {
      writer.writeBits(b, 8);
    }

    // Optional 16-bit (blockSize - 1)
    if (blockCode === 7) {
      writer.writeBits(blockSize - 1, 16);
    }

    // Optional sample rate bytes
    for (const b of srInfo.extraBytes) {
      writer.writeBits(b, 8);
    }

    const headerEndByte = writer.getByteLength();
    const headerCrc = crc8Flac(writer.getBytesSlice(frameStartByte, headerEndByte));
    writer.writeBits(headerCrc, 8);

    // Encode each channel subframe
    for (let c = 0; c < numChannels; c++) {
      const chData = channels[c];
      const intSamples = new Int32Array(blockSize);
      for (let i = 0; i < blockSize; i++) {
        const s = Math.max(-1, Math.min(1, chData[offset + i]));
        intSamples[i] = Math.max(minInt, Math.min(maxInt, Math.round(s * scale)));
      }
      encodeSubframe(writer, intSamples, bitDepth);
    }

    writer.alignToByte();
    const frameEndByte = writer.getByteLength();
    const frameCrc = crc16Flac(writer.getBytesSlice(frameStartByte, frameEndByte));
    writer.writeBits(frameCrc, 16);

    offset += blockSize;
    frameIdx++;
    if (totalSamples === 0) break;
  }

  return writer.toUint8Array();
}
