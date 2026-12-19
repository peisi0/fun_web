import { DspParams } from '../types/audio';
import { createSpaceImpulseBuffer } from './impulseGenerator';

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function linearToDb(lin: number): number {
  return 20 * Math.log10(Math.max(1e-6, lin));
}

export function buildTapeDriveCurve(drivePct: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const buffer = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buffer);
  const amount = Math.max(0, Math.min(100, drivePct)) / 100;
  const k = 1 + amount * 6.5;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // Slight even-harmonic asymmetry at higher drive
    const asym = x + amount * 0.06 * (x * x);
    curve[i] = Math.tanh(k * asym) / (norm || 1);
  }
  return curve;
}

export interface DspChainNodes {
  input: GainNode;
  output: GainNode;
  inputGainNode: GainNode;
  hpf: BiquadFilterNode;
  eqLow: BiquadFilterNode;
  eqLowMid: BiquadFilterNode;
  eqHighMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  lpf: BiquadFilterNode;
  deEsser: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  makeupGain: GainNode;
  tapeShaper: WaveShaperNode;
  tapeTrim: GainNode;
  convolver: ConvolverNode;
  dryGain: GainNode;
  wetGain: GainNode;
  monoMerger: GainNode;
  panner: StereoPannerNode;
  limiter: DynamicsCompressorNode;
  soloBandNode: BiquadFilterNode;
  soloDryGain: GainNode;
  soloWetGain: GainNode;
  setSoloAudition: (enabled: boolean, freqHz: number, q: number, ctx: BaseAudioContext) => void;
  updateParams: (params: DspParams, bypassed: boolean, ctx: BaseAudioContext) => void;
}

export function buildDspChain(
  ctx: BaseAudioContext,
  params: DspParams,
  bypassed = false
): DspChainNodes {
  const input = ctx.createGain();
  const inputGainNode = ctx.createGain();
  const hpf = ctx.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.Q.value = 0.707;

  const eqLow = ctx.createBiquadFilter();
  eqLow.type = 'lowshelf';

  const eqLowMid = ctx.createBiquadFilter();
  eqLowMid.type = 'peaking';

  const eqHighMid = ctx.createBiquadFilter();
  eqHighMid.type = 'peaking';

  const eqHigh = ctx.createBiquadFilter();
  eqHigh.type = 'highshelf';

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.Q.value = 0.707;

  const deEsser = ctx.createBiquadFilter();
  deEsser.type = 'peaking';
  deEsser.Q.value = 4.5;

  const compressor = ctx.createDynamicsCompressor();
  const makeupGain = ctx.createGain();

  const tapeShaper = ctx.createWaveShaper();
  tapeShaper.oversample = '4x';
  const tapeTrim = ctx.createGain();

  const convolver = ctx.createConvolver();
  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const postSpaceMix = ctx.createGain();

  const monoMerger = ctx.createGain();
  const panner = ctx.createStereoPanner();

  // Brickwall safety ceiling at -0.3 dBFS
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -0.5;
  limiter.knee.value = 0.5;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.045;

  const output = ctx.createGain();

  const soloBandNode = ctx.createBiquadFilter();
  soloBandNode.type = 'bandpass';
  soloBandNode.frequency.value = 1000;
  soloBandNode.Q.value = 1.4;
  const soloDryGain = ctx.createGain();
  const soloWetGain = ctx.createGain();
  soloDryGain.gain.value = 1;
  soloWetGain.gain.value = 0;

  // Routing:
  // input -> inputGainNode -> hpf -> eqLow -> eqLowMid -> eqHighMid -> eqHigh -> lpf -> deEsser
  // -> compressor -> makeupGain -> tapeShaper -> tapeTrim -> [dryGain & convolver->wetGain] -> postSpaceMix
  // -> monoMerger -> panner -> limiter -> [soloDryGain | soloBandNode->soloWetGain] -> output
  input.connect(inputGainNode);
  inputGainNode.connect(hpf);
  hpf.connect(eqLow);
  eqLow.connect(eqLowMid);
  eqLowMid.connect(eqHighMid);
  eqHighMid.connect(eqHigh);
  eqHigh.connect(lpf);
  lpf.connect(deEsser);
  deEsser.connect(compressor);
  compressor.connect(makeupGain);
  makeupGain.connect(tapeShaper);
  tapeShaper.connect(tapeTrim);

  tapeTrim.connect(dryGain);
  dryGain.connect(postSpaceMix);

  tapeTrim.connect(convolver);
  convolver.connect(wetGain);
  wetGain.connect(postSpaceMix);

  postSpaceMix.connect(monoMerger);
  monoMerger.connect(panner);
  panner.connect(limiter);
  limiter.connect(soloDryGain);
  soloDryGain.connect(output);
  limiter.connect(soloBandNode);
  soloBandNode.connect(soloWetGain);
  soloWetGain.connect(output);

  let currentIrModel = '';
  let currentDrive = -1;

  const updateParams = (p: DspParams, isBypass: boolean, targetCtx: BaseAudioContext) => {
    const now = targetCtx.currentTime;
    const smooth = 0.012;
    const setParam = (ap: AudioParam, val: number) => {
      if (typeof ap.setTargetAtTime === 'function' && targetCtx instanceof AudioContext) {
        ap.setTargetAtTime(val, now, smooth);
      } else {
        ap.setValueAtTime(val, now);
      }
    };

    const effective = isBypass
      ? {
          inputGainDb: 0,
          phaseInvert: false,
          hpfHz: 20,
          lpfHz: 20000,
          eqLow: { freq: 110, gain: 0, q: 0.7 },
          eqLowMid: { freq: 420, gain: 0, q: 1.4 },
          eqHighMid: { freq: 2800, gain: 0, q: 1.2 },
          eqHigh: { freq: 8500, gain: 0, q: 0.7 },
          deEsserDb: 0,
          deEsserFreqHz: 6400,
          compThresholdDb: 0,
          compRatio: 1,
          compAttackMs: 12,
          compReleaseMs: 160,
          compKneeDb: 0,
          compMakeupDb: 0,
          tapeDrive: 0,
          reverbMix: 0,
          pan: 0,
          monoSum: false,
          reverbModel: p.reverbModel,
        }
      : p;

    const nyq = targetCtx.sampleRate * 0.45;
    const clampHz = (hz: number) => Math.max(20, Math.min(nyq, hz));

    const phaseMult = effective.phaseInvert ? -1 : 1;
    setParam(inputGainNode.gain, dbToLinear(effective.inputGainDb) * phaseMult);

    setParam(hpf.frequency, clampHz(effective.hpfHz));
    setParam(lpf.frequency, clampHz(effective.lpfHz));

    setParam(eqLow.frequency, clampHz(effective.eqLow.freq));
    setParam(eqLow.gain, effective.eqLow.gain);

    setParam(eqLowMid.frequency, clampHz(effective.eqLowMid.freq));
    setParam(eqLowMid.gain, effective.eqLowMid.gain);
    setParam(eqLowMid.Q, Math.max(0.3, Math.min(12, effective.eqLowMid.q)));

    setParam(eqHighMid.frequency, clampHz(effective.eqHighMid.freq));
    setParam(eqHighMid.gain, effective.eqHighMid.gain);
    setParam(eqHighMid.Q, Math.max(0.3, Math.min(12, effective.eqHighMid.q)));

    setParam(eqHigh.frequency, clampHz(effective.eqHigh.freq));
    setParam(eqHigh.gain, effective.eqHigh.gain);

    setParam(deEsser.frequency, clampHz(effective.deEsserFreqHz));
    setParam(deEsser.gain, effective.deEsserDb);

    setParam(compressor.threshold, Math.max(-50, Math.min(0, effective.compThresholdDb)));
    setParam(compressor.ratio, Math.max(1, Math.min(20, effective.compRatio)));
    setParam(compressor.attack, Math.max(0.001, Math.min(0.2, effective.compAttackMs / 1000)));
    setParam(compressor.release, Math.max(0.02, Math.min(1.0, effective.compReleaseMs / 1000)));
    setParam(compressor.knee, Math.max(0, Math.min(40, effective.compKneeDb)));
    setParam(makeupGain.gain, dbToLinear(effective.compMakeupDb));

    if (Math.abs(effective.tapeDrive - currentDrive) > 0.5) {
      currentDrive = effective.tapeDrive;
      tapeShaper.curve = buildTapeDriveCurve(effective.tapeDrive);
    }
    const driveCompensation = 1 / (1 + (effective.tapeDrive / 100) * 0.25);
    setParam(tapeTrim.gain, driveCompensation);

    if (currentIrModel !== effective.reverbModel) {
      currentIrModel = effective.reverbModel;
      convolver.buffer = createSpaceImpulseBuffer(targetCtx, effective.reverbModel);
    }

    const wet = Math.max(0, Math.min(1, effective.reverbMix / 100));
    setParam(dryGain.gain, Math.cos(wet * Math.PI * 0.5));
    setParam(wetGain.gain, Math.sin(wet * Math.PI * 0.5) * 0.85);

    monoMerger.channelCount = effective.monoSum ? 1 : 2;
    monoMerger.channelCountMode = 'explicit';
    setParam(panner.pan, Math.max(-1, Math.min(1, effective.pan)));
  };

  const setSoloAudition = (enabled: boolean, freqHz: number, q: number, targetCtx: BaseAudioContext) => {
    const now = targetCtx.currentTime;
    const smooth = 0.015;
    const nyq = targetCtx.sampleRate * 0.45;
    const f = Math.max(25, Math.min(nyq, freqHz));
    const clampedQ = Math.max(0.4, Math.min(12, q));
    if (typeof soloBandNode.frequency.setTargetAtTime === 'function' && targetCtx instanceof AudioContext) {
      soloBandNode.frequency.setTargetAtTime(f, now, smooth);
      soloBandNode.Q.setTargetAtTime(clampedQ, now, smooth);
      soloDryGain.gain.setTargetAtTime(enabled ? 0 : 1, now, smooth);
      soloWetGain.gain.setTargetAtTime(enabled ? 1.8 : 0, now, smooth);
    } else {
      soloBandNode.frequency.setValueAtTime(f, now);
      soloBandNode.Q.setValueAtTime(clampedQ, now);
      soloDryGain.gain.setValueAtTime(enabled ? 0 : 1, now);
      soloWetGain.gain.setValueAtTime(enabled ? 1.8 : 0, now);
    }
  };

  updateParams(params, bypassed, ctx);

  return {
    input,
    output,
    inputGainNode,
    hpf,
    eqLow,
    eqLowMid,
    eqHighMid,
    eqHigh,
    lpf,
    deEsser,
    compressor,
    makeupGain,
    tapeShaper,
    tapeTrim,
    convolver,
    dryGain,
    wetGain,
    monoMerger,
    panner,
    limiter,
    soloBandNode,
    soloDryGain,
    soloWetGain,
    setSoloAudition,
    updateParams,
  };
}

// Pure RBJ Biquad magnitude response math (works identically in browser Canvas & Node/Vitest)
type BiquadType = 'highpass' | 'lowpass' | 'lowshelf' | 'highshelf' | 'peaking';

function biquadMagDb(
  type: BiquadType,
  freqHz: number,
  gainDb: number,
  q: number,
  sampleRate: number,
  evalHz: number
): number {
  const f0 = Math.max(10, Math.min(sampleRate * 0.48, freqHz));
  const w0 = (2 * Math.PI * f0) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const A = Math.pow(10, gainDb / 40);
  const alpha = sinW0 / (2 * Math.max(0.1, q));

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;

  switch (type) {
    case 'highpass': {
      b0 = (1 + cosW0) / 2;
      b1 = -(1 + cosW0);
      b2 = (1 + cosW0) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosW0;
      a2 = 1 - alpha;
      break;
    }
    case 'lowpass': {
      b0 = (1 - cosW0) / 2;
      b1 = 1 - cosW0;
      b2 = (1 - cosW0) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosW0;
      a2 = 1 - alpha;
      break;
    }
    case 'peaking': {
      b0 = 1 + alpha * A;
      b1 = -2 * cosW0;
      b2 = 1 - alpha * A;
      a0 = 1 + alpha / A;
      a1 = -2 * cosW0;
      a2 = 1 - alpha / A;
      break;
    }
    case 'lowshelf': {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 - (A - 1) * cosW0 + sq);
      b1 = 2 * A * (A - 1 - (A + 1) * cosW0);
      b2 = A * (A + 1 - (A - 1) * cosW0 - sq);
      a0 = A + 1 + (A - 1) * cosW0 + sq;
      a1 = -2 * (A - 1 + (A + 1) * cosW0);
      a2 = A + 1 + (A - 1) * cosW0 - sq;
      break;
    }
    case 'highshelf': {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 + (A - 1) * cosW0 + sq);
      b1 = -2 * A * (A - 1 + (A + 1) * cosW0);
      b2 = A * (A + 1 + (A - 1) * cosW0 - sq);
      a0 = A + 1 - (A - 1) * cosW0 + sq;
      a1 = 2 * (A - 1 - (A + 1) * cosW0);
      a2 = A + 1 - (A - 1) * cosW0 - sq;
      break;
    }
  }

  const w = (2 * Math.PI * evalHz) / sampleRate;
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cos2W = Math.cos(2 * w);
  const sin2W = Math.sin(2 * w);

  const numRe = b0 + b1 * cosW + b2 * cos2W;
  const numIm = -b1 * sinW - b2 * sin2W;
  const denRe = a0 + a1 * cosW + a2 * cos2W;
  const denIm = -a1 * sinW - a2 * sin2W;

  const magSq = (numRe * numRe + numIm * numIm) / Math.max(1e-18, denRe * denRe + denIm * denIm);
  return 10 * Math.log10(Math.max(1e-12, magSq));
}

export function computeEqResponseCurve(
  params: DspParams,
  freqsHz: number[],
  sampleRate = 48000
): number[] {
  return freqsHz.map((f) => {
    let db = 0;
    if (params.hpfHz > 21) {
      db += biquadMagDb('highpass', params.hpfHz, 0, 0.707, sampleRate, f);
    }
    if (params.lpfHz < 19800) {
      db += biquadMagDb('lowpass', params.lpfHz, 0, 0.707, sampleRate, f);
    }
    db += biquadMagDb('lowshelf', params.eqLow.freq, params.eqLow.gain, 0.707, sampleRate, f);
    db += biquadMagDb('peaking', params.eqLowMid.freq, params.eqLowMid.gain, params.eqLowMid.q, sampleRate, f);
    db += biquadMagDb('peaking', params.eqHighMid.freq, params.eqHighMid.gain, params.eqHighMid.q, sampleRate, f);
    db += biquadMagDb('highshelf', params.eqHigh.freq, params.eqHigh.gain, 0.707, sampleRate, f);
    if (Math.abs(params.deEsserDb) > 0.1) {
      db += biquadMagDb('peaking', params.deEsserFreqHz, params.deEsserDb, 4.5, sampleRate, f);
    }
    return db;
  });
}
