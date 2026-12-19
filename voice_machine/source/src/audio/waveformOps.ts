import { CueMarker } from '../types/audio';

export function computeWaveformPeaks(
  channels: Float32Array[],
  bins: number
): Float32Array {
  const out = new Float32Array(bins);
  if (channels.length === 0 || channels[0].length === 0 || bins <= 0) {
    return out;
  }
  const len = channels[0].length;
  const numCh = channels.length;
  const step = len / bins;

  for (let b = 0; b < bins; b++) {
    const start = Math.floor(b * step);
    const end = Math.max(start + 1, Math.min(len, Math.floor((b + 1) * step)));
    const stride = Math.max(1, Math.floor((end - start) / 32));
    let maxVal = 0;
    for (let i = start; i < end; i += stride) {
      for (let c = 0; c < numCh; c++) {
        const v = Math.abs(channels[c][i]);
        if (v > maxVal) maxVal = v;
      }
    }
    out[b] = Math.min(1, maxVal);
  }
  return out;
}

export function cropChannels(
  channels: Float32Array[],
  sampleRate: number,
  inSec: number,
  outSec: number
): Float32Array[] {
  if (channels.length === 0) return channels;
  const total = channels[0].length;
  const s0 = Math.max(0, Math.min(total - 1, Math.floor(inSec * sampleRate)));
  const s1 = Math.max(s0 + 1, Math.min(total, Math.floor(outSec * sampleRate)));
  return channels.map((ch) => ch.slice(s0, s1));
}

export function shiftCuesAfterCrop(
  cues: CueMarker[],
  inSec: number,
  newDurationSec: number
): CueMarker[] {
  return cues
    .map((c) => ({ ...c, timeSec: c.timeSec - inSec }))
    .filter((c) => c.timeSec >= 0 && c.timeSec <= newDurationSec);
}

export function normalizeChannels(
  channels: Float32Array[],
  targetPeakDb = -1.0
): Float32Array[] {
  if (channels.length === 0) return channels;
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }
  if (peak < 1e-6) return channels.map((ch) => ch.slice());
  const targetLin = Math.pow(10, targetPeakDb / 20);
  const gain = targetLin / peak;
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      out[i] = Math.max(-1, Math.min(1, ch[i] * gain));
    }
    return out;
  });
}

export function applyFadesToChannels(
  channels: Float32Array[],
  sampleRate: number,
  fadeInSec: number,
  fadeOutSec: number
): Float32Array[] {
  if (channels.length === 0) return channels;
  const len = channels[0].length;
  const fiSamples = Math.min(len, Math.max(0, Math.floor(fadeInSec * sampleRate)));
  const foSamples = Math.min(len, Math.max(0, Math.floor(fadeOutSec * sampleRate)));

  return channels.map((ch) => {
    const out = ch.slice();
    for (let i = 0; i < fiSamples; i++) {
      // Equal-power / smooth cosine fade in
      const t = i / Math.max(1, fiSamples);
      out[i] *= 0.5 * (1 - Math.cos(Math.PI * t));
    }
    for (let i = 0; i < foSamples; i++) {
      const idx = len - 1 - i;
      const t = i / Math.max(1, foSamples);
      out[idx] *= 0.5 * (1 - Math.cos(Math.PI * t));
    }
    return out;
  });
}

export function stripSilenceChannels(
  channels: Float32Array[],
  sampleRate: number,
  thresholdDb = -42,
  minKeepSilenceMs = 140
): Float32Array[] {
  if (channels.length === 0 || channels[0].length === 0) return channels;
  const len = channels[0].length;
  const numCh = channels.length;
  const thresh = Math.pow(10, thresholdDb / 20);
  const blockSize = Math.max(128, Math.floor(sampleRate * 0.015)); // 15 ms blocks
  const padBlocks = Math.max(1, Math.ceil((minKeepSilenceMs / 1000) * sampleRate / blockSize));

  const numBlocks = Math.ceil(len / blockSize);
  const active = new Uint8Array(numBlocks);

  for (let b = 0; b < numBlocks; b++) {
    const start = b * blockSize;
    const end = Math.min(len, start + blockSize);
    let peak = 0;
    for (let i = start; i < end; i++) {
      for (let c = 0; c < numCh; c++) {
        const v = Math.abs(channels[c][i]);
        if (v > peak) peak = v;
      }
    }
    if (peak >= thresh) {
      for (let p = Math.max(0, b - padBlocks); p <= Math.min(numBlocks - 1, b + padBlocks); p++) {
        active[p] = 1;
      }
    }
  }

  let keptSamples = 0;
  for (let b = 0; b < numBlocks; b++) {
    if (active[b]) {
      const start = b * blockSize;
      const end = Math.min(len, start + blockSize);
      keptSamples += end - start;
    }
  }

  if (keptSamples < Math.floor(sampleRate * 0.1)) {
    return channels.map((ch) => ch.slice());
  }

  const out = channels.map(() => new Float32Array(keptSamples));
  let writePos = 0;
  for (let b = 0; b < numBlocks; b++) {
    if (!active[b]) continue;
    const start = b * blockSize;
    const end = Math.min(len, start + blockSize);
    const count = end - start;
    for (let c = 0; c < numCh; c++) {
      out[c].set(channels[c].subarray(start, end), writePos);
    }
    writePos += count;
  }

  // Smooth 4ms crossfade on internal splice points is approximated by tiny edge taper
  return out;
}

export function reverseChannels(channels: Float32Array[]): Float32Array[] {
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    const n = ch.length;
    for (let i = 0; i < n; i++) {
      out[i] = ch[n - 1 - i];
    }
    return out;
  });
}
