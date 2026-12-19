import { Mp3Encoder } from '@breezystack/lamejs';

function floatToInt16(src: Float32Array): Int16Array {
  const out = new Int16Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const s = Math.max(-1, Math.min(1, src[i]));
    out[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }
  return out;
}

export function encodeMp3(
  channels: Float32Array[],
  sampleRate: number,
  bitrateKbps: 128 | 192 | 256 | 320
): Uint8Array {
  const numCh = channels.length >= 2 ? 2 : 1;
  // MPEG-1/2 Layer III supports standard sample rates (closest supported if e.g. 96kHz)
  const validRates = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
  const sr = validRates.includes(sampleRate) ? sampleRate : 44100;

  const encoder = new Mp3Encoder(numCh, sr, bitrateKbps);
  const left = floatToInt16(channels[0]);
  const right = numCh === 2 ? floatToInt16(channels[1]) : undefined;

  const chunkSize = 1152;
  const parts: Uint8Array[] = [];
  let totalBytes = 0;

  for (let i = 0; i < left.length; i += chunkSize) {
    const lChunk = left.subarray(i, i + chunkSize);
    const rChunk = right ? right.subarray(i, i + chunkSize) : undefined;
    const mp3buf =
      numCh === 2 && rChunk
        ? encoder.encodeBuffer(lChunk, rChunk)
        : encoder.encodeBuffer(lChunk);
    if (mp3buf.length > 0) {
      const u8 = new Uint8Array(mp3buf);
      parts.push(u8);
      totalBytes += u8.length;
    }
  }

  const endBuf = encoder.flush();
  if (endBuf.length > 0) {
    const u8 = new Uint8Array(endBuf);
    parts.push(u8);
    totalBytes += u8.length;
  }

  const result = new Uint8Array(totalBytes);
  let pos = 0;
  for (const part of parts) {
    result.set(part, pos);
    pos += part.length;
  }
  return result;
}
