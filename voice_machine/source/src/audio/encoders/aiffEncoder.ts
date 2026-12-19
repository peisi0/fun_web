function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

// Write 80-bit IEEE 754 extended precision float (big-endian) for AIFF sampleRate
function writeFloat80BE(view: DataView, offset: number, value: number) {
  if (value === 0) {
    for (let i = 0; i < 10; i++) view.setUint8(offset + i, 0);
    return;
  }
  const sign = value < 0 ? 0x8000 : 0;
  let v = Math.abs(value);
  const exp = Math.floor(Math.log2(v));
  const biasedExp = exp + 16383;
  // Normalize mantissa into [1, 2) -> scale by 2^63
  const scaled = v * Math.pow(2, 63 - exp);
  const hi = Math.floor(scaled / 4294967296);
  const lo = Math.floor(scaled - hi * 4294967296);

  view.setUint16(offset, sign | (biasedExp & 0x7fff), false);
  view.setUint32(offset + 2, hi >>> 0, false);
  view.setUint32(offset + 6, lo >>> 0, false);
}

export function encodeAiff(
  channels: Float32Array[],
  sampleRate: number,
  bitDepth: 16 | 24
): Uint8Array {
  const numChannels = channels.length;
  const numSamples = numChannels > 0 ? channels[0].length : 0;
  const bytesPerSample = bitDepth / 8;
  const sampleDataSize = numSamples * numChannels * bytesPerSample;
  const paddedSampleDataSize = sampleDataSize + (sampleDataSize % 2);
  const ssndChunkSize = 8 + paddedSampleDataSize;
  const commChunkSize = 18;
  // FORM header (12) + COMM (8 + 18) + SSND (8 + ssndChunkSize)
  const totalSize = 12 + 8 + commChunkSize + 8 + ssndChunkSize;
  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);

  // FORM header
  writeAscii(view, 0, 'FORM');
  view.setUint32(4, totalSize - 8, false);
  writeAscii(view, 8, 'AIFF');

  // COMM chunk
  writeAscii(view, 12, 'COMM');
  view.setUint32(16, commChunkSize, false);
  view.setInt16(20, numChannels, false);
  view.setUint32(22, numSamples, false);
  view.setInt16(26, bitDepth, false);
  writeFloat80BE(view, 28, sampleRate);

  // SSND chunk
  const ssndOffset = 38;
  writeAscii(view, ssndOffset, 'SSND');
  view.setUint32(ssndOffset + 4, ssndChunkSize, false);
  view.setUint32(ssndOffset + 8, 0, false); // offset
  view.setUint32(ssndOffset + 12, 0, false); // blockSize

  let offset = ssndOffset + 16;
  if (bitDepth === 24) {
    for (let i = 0; i < numSamples; i++) {
      for (let c = 0; c < numChannels; c++) {
        const s = Math.max(-1, Math.min(1, channels[c][i]));
        const intVal = Math.max(-8388608, Math.min(8388607, Math.round(s * 8388607)));
        view.setUint8(offset, (intVal >> 16) & 0xff);
        view.setUint8(offset + 1, (intVal >> 8) & 0xff);
        view.setUint8(offset + 2, intVal & 0xff);
        offset += 3;
      }
    }
  } else {
    for (let i = 0; i < numSamples; i++) {
      for (let c = 0; c < numChannels; c++) {
        const s = Math.max(-1, Math.min(1, channels[c][i]));
        const intVal = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
        view.setInt16(offset, intVal, false);
        offset += 2;
      }
    }
  }

  return new Uint8Array(buffer);
}
