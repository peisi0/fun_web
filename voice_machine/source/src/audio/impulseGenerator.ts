import { SpaceModel } from '../types/audio';

const irCache = new Map<string, AudioBuffer>();

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

export function createSpaceImpulseBuffer(
  ctx: BaseAudioContext,
  model: SpaceModel
): AudioBuffer {
  const key = `${model}@${ctx.sampleRate}`;
  const cached = irCache.get(key);
  if (cached && cached.sampleRate === ctx.sampleRate) {
    return cached;
  }

  const specs: Record<SpaceModel, { duration: number; decay: number; preDelayMs: number; dampHz: number }> = {
    booth: { duration: 0.32, decay: 5.5, preDelayMs: 4, dampHz: 4200 },
    room: { duration: 0.85, decay: 3.4, preDelayMs: 11, dampHz: 5600 },
    plate: { duration: 1.55, decay: 2.5, preDelayMs: 6, dampHz: 7800 },
    hall: { duration: 2.45, decay: 2.0, preDelayMs: 22, dampHz: 4600 },
  };

  const spec = specs[model];
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * spec.duration));
  const preDelaySamples = Math.floor((spec.preDelayMs / 1000) * sr);
  const buffer = ctx.createBuffer(2, length, sr);

  const dampCoeff = Math.exp((-2 * Math.PI * spec.dampHz) / sr);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    const rand = seededRand(ch === 0 ? 1337 : 7331 + model.length * 97);
    let lp = 0;

    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / sr;
      const env = Math.exp(-spec.decay * t);
      const white = rand();
      lp = dampCoeff * lp + (1 - dampCoeff) * white;
      // Early reflection taps
      let early = 0;
      if (i === preDelaySamples + Math.floor(0.008 * sr)) early = 0.55;
      if (i === preDelaySamples + Math.floor(0.019 * sr)) early = ch === 0 ? 0.38 : -0.35;
      if (i === preDelaySamples + Math.floor(0.031 * sr)) early = ch === 0 ? -0.24 : 0.27;
      data[i] = (lp * 0.65 * env + early) * 0.5;
    }
  }

  irCache.set(key, buffer);
  return buffer;
}
