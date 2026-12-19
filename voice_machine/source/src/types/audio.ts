export type HardwareMode = 'TAPE' | 'EQ' | 'DYN' | 'FX' | 'CONV' | 'MEMO';

export type ChassisFinish = 'silver' | 'carbon';

export type ExportFormat = 'wav' | 'flac' | 'mp3' | 'm4a' | 'aiff' | 'webm';

export type SpaceModel = 'booth' | 'room' | 'plate' | 'hall';

export type EqBandKey = 'hpf' | 'low' | 'lmid' | 'hmid' | 'high' | 'lpf' | 'deess';

export interface CueMarker {
  id: string;
  label: string;
  timeSec: number;
  color: string;
}

export interface EqBandParams {
  freq: number;
  gain: number;
  q: number;
}

export interface DspParams {
  inputGainDb: number;
  phaseInvert: boolean;
  noiseGateDb: number; // -80 (off) to -20 dB
  gateReleaseMs: number;
  hpfHz: number; // 20 - 1000 Hz
  lpfHz: number; // 1000 - 20000 Hz
  eqLow: EqBandParams;
  eqLowMid: EqBandParams;
  eqHighMid: EqBandParams;
  eqHigh: EqBandParams;
  deEsserDb: number; // 0 to -18 dB
  deEsserFreqHz: number; // 4000 - 10000 Hz
  compThresholdDb: number; // -50 to 0 dB
  compRatio: number; // 1 to 20
  compAttackMs: number; // 1 to 100 ms
  compReleaseMs: number; // 20 to 1000 ms
  compKneeDb: number; // 0 to 24 dB
  compMakeupDb: number; // -6 to 24 dB
  tapeDrive: number; // 0 to 100 %
  reverbModel: SpaceModel;
  reverbMix: number; // 0 to 100 %
  speed: number; // 0.5 to 2.0
  pitchSemitones: number; // -12 to +12
  tapeLink: boolean; // true = analog varispeed (pitch linked to speed), false = independent
  pan: number; // -1 to +1
  monoSum: boolean;
}

export interface MemoRecord {
  id: string;
  reelNumber: number;
  title: string;
  createdAt: number;
  sampleRate: number;
  channels: Float32Array[]; // raw 32-bit float channels
  durationSec: number;
  inSec: number;
  outSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  cues: CueMarker[];
  dsp: DspParams;
  favorite: boolean;
  sourceInfo?: string;
}

export interface ExportOptions {
  format: ExportFormat;
  sampleRate: 22050 | 44100 | 48000 | 96000;
  bitDepth: 16 | 24 | 32; // for wav/aiff/flac
  bitrateKbps: 128 | 192 | 256 | 320; // for mp3/m4a/webm
  bakeDsp: boolean;
  mono: boolean;
  useTrimAndFades: boolean;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
}

export interface EncoderDef {
  id: string;
  label: string;
  color: 'blue' | 'ochre' | 'silver' | 'orange';
  valueText: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  value: number;
  unit?: string;
  logScale?: boolean;
}

export const DEFAULT_DSP_PARAMS: DspParams = {
  inputGainDb: 0,
  phaseInvert: false,
  noiseGateDb: -80,
  gateReleaseMs: 140,
  hpfHz: 60,
  lpfHz: 18500,
  eqLow: { freq: 110, gain: 0, q: 0.7 },
  eqLowMid: { freq: 420, gain: 0, q: 1.4 },
  eqHighMid: { freq: 2800, gain: 0, q: 1.2 },
  eqHigh: { freq: 8500, gain: 0, q: 0.7 },
  deEsserDb: 0,
  deEsserFreqHz: 6400,
  compThresholdDb: -18,
  compRatio: 3.0,
  compAttackMs: 12,
  compReleaseMs: 160,
  compKneeDb: 8,
  compMakeupDb: 2.0,
  tapeDrive: 12,
  reverbModel: 'booth',
  reverbMix: 0,
  speed: 1.0,
  pitchSemitones: 0,
  tapeLink: false,
  pan: 0,
  monoSum: false,
};

export interface EqPreset {
  name: string;
  patch: Partial<DspParams>;
}

export const EQ_PRESETS: EqPreset[] = [
  {
    name: 'FLAT',
    patch: {
      hpfHz: 20,
      lpfHz: 20000,
      eqLow: { freq: 110, gain: 0, q: 0.7 },
      eqLowMid: { freq: 420, gain: 0, q: 1.4 },
      eqHighMid: { freq: 2800, gain: 0, q: 1.2 },
      eqHigh: { freq: 8500, gain: 0, q: 0.7 },
      deEsserDb: 0,
    },
  },
  {
    name: 'VOICE PRO',
    patch: {
      hpfHz: 85,
      lpfHz: 17500,
      eqLow: { freq: 120, gain: 1.5, q: 0.7 },
      eqLowMid: { freq: 340, gain: -3.2, q: 1.8 },
      eqHighMid: { freq: 3100, gain: 3.5, q: 1.3 },
      eqHigh: { freq: 10000, gain: 2.5, q: 0.7 },
      deEsserDb: -4.5,
    },
  },
  {
    name: 'INTERVIEW',
    patch: {
      hpfHz: 110,
      lpfHz: 15000,
      eqLow: { freq: 130, gain: -1.5, q: 0.8 },
      eqLowMid: { freq: 450, gain: -2.0, q: 1.5 },
      eqHighMid: { freq: 2600, gain: 4.5, q: 1.1 },
      eqHigh: { freq: 8000, gain: 1.0, q: 0.8 },
      deEsserDb: -3.0,
    },
  },
  {
    name: 'WARM RADIO',
    patch: {
      hpfHz: 65,
      lpfHz: 14500,
      eqLow: { freq: 105, gain: 4.5, q: 0.7 },
      eqLowMid: { freq: 380, gain: -2.8, q: 1.6 },
      eqHighMid: { freq: 2200, gain: 2.2, q: 1.0 },
      eqHigh: { freq: 9000, gain: 1.8, q: 0.7 },
      deEsserDb: -4.0,
    },
  },
  {
    name: 'DE-MUD',
    patch: {
      hpfHz: 100,
      lpfHz: 18500,
      eqLow: { freq: 110, gain: -1.0, q: 0.7 },
      eqLowMid: { freq: 290, gain: -6.0, q: 2.2 },
      eqHighMid: { freq: 3500, gain: 2.5, q: 1.4 },
      eqHigh: { freq: 9500, gain: 2.0, q: 0.7 },
      deEsserDb: -2.0,
    },
  },
  {
    name: 'TELEPHONE',
    patch: {
      hpfHz: 340,
      lpfHz: 3400,
      eqLow: { freq: 200, gain: -6.0, q: 0.7 },
      eqLowMid: { freq: 850, gain: 3.0, q: 1.5 },
      eqHighMid: { freq: 2100, gain: 5.5, q: 1.8 },
      eqHigh: { freq: 6000, gain: -8.0, q: 0.7 },
      deEsserDb: 0,
    },
  },
];
