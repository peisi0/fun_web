// Pure TypeScript Pitch Shifter (dual-delay Hann crossfading) + Smooth RMS Noise Gate
// Shared cleanly between offline export (direct Float32Array processing) and live AudioWorklet.

export function processNoiseGateBuffer(
  channels: Float32Array[],
  sampleRate: number,
  thresholdDb: number,
  releaseMs: number
): Float32Array[] {
  if (thresholdDb <= -79.5 || channels.length === 0) {
    return channels;
  }

  const len = channels[0].length;
  const numCh = channels.length;
  const out = channels.map((ch) => new Float32Array(ch.length));

  const openThresh = Math.pow(10, thresholdDb / 20);
  const closeThresh = openThresh * 0.63; // ~4 dB hysteresis prevents chatter
  const envCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.008));
  const attackCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.003));
  const releaseCoeff = Math.exp(-1 / Math.max(1, sampleRate * (Math.max(15, releaseMs) / 1000)));

  let env = 0;
  let gateGain = 0;
  let gateOpen = false;

  for (let i = 0; i < len; i++) {
    let peak = 0;
    for (let c = 0; c < numCh; c++) {
      const v = Math.abs(channels[c][i]);
      if (v > peak) peak = v;
    }

    env = envCoeff * env + (1 - envCoeff) * peak;

    if (!gateOpen && env >= openThresh) {
      gateOpen = true;
    } else if (gateOpen && env < closeThresh) {
      gateOpen = false;
    }

    const target = gateOpen ? 1 : 0;
    const coeff = target > gateGain ? attackCoeff : releaseCoeff;
    gateGain = coeff * gateGain + (1 - coeff) * target;

    for (let c = 0; c < numCh; c++) {
      out[c][i] = channels[c][i] * gateGain;
    }
  }

  return out;
}

export function processPitchShiftBuffer(
  channels: Float32Array[],
  sampleRate: number,
  semitones: number
): Float32Array[] {
  if (Math.abs(semitones) < 0.05 || channels.length === 0) {
    return channels;
  }

  const len = channels[0].length;
  const numCh = channels.length;
  const out = channels.map(() => new Float32Array(len));

  const pitchRatio = Math.pow(2, semitones / 12);
  const windowSize = Math.max(1024, Math.min(4096, Math.round(sampleRate * 0.048)));
  const bufSize = windowSize * 2;
  const phaseStep = (1 - pitchRatio) / windowSize;

  for (let c = 0; c < numCh; c++) {
    const src = channels[c];
    const dst = out[c];
    const ring = new Float32Array(bufSize);
    let writeIdx = 0;
    let phase = 0;

    for (let i = 0; i < len; i++) {
      ring[writeIdx] = src[i];

      let p1 = phase;
      while (p1 < 0) p1 += 1;
      while (p1 >= 1) p1 -= 1;

      let p2 = p1 + 0.5;
      if (p2 >= 1) p2 -= 1;

      const delay1 = p1 * windowSize;
      const delay2 = p2 * windowSize;

      const readSample = (delay: number) => {
        let pos = writeIdx - delay;
        while (pos < 0) pos += bufSize;
        const i0 = Math.floor(pos) % bufSize;
        const i1 = (i0 + 1) % bufSize;
        const frac = pos - Math.floor(pos);
        return ring[i0] * (1 - frac) + ring[i1] * frac;
      };

      const w1 = 0.5 * (1 - Math.cos(2 * Math.PI * p1));
      const w2 = 0.5 * (1 - Math.cos(2 * Math.PI * p2));

      dst[i] = readSample(delay1) * w1 + readSample(delay2) * w2;

      writeIdx = (writeIdx + 1) % bufSize;
      phase += phaseStep;
      if (phase >= 1) phase -= 1;
      if (phase < 0) phase += 1;
    }
  }

  return out;
}

const PITCH_GATE_WORKLET_CODE = `
class VM7PitchGateProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'semitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
      { name: 'gateThresholdDb', defaultValue: -80, minValue: -80, maxValue: -20, automationRate: 'k-rate' },
      { name: 'gateReleaseMs', defaultValue: 140, minValue: 20, maxValue: 800, automationRate: 'k-rate' },
      { name: 'bypass', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.windowSize = Math.max(1024, Math.min(4096, Math.round(sampleRate * 0.048)));
    this.bufSize = this.windowSize * 2;
    this.rings = [new Float32Array(this.bufSize), new Float32Array(this.bufSize)];
    this.writeIdx = 0;
    this.phase = 0;
    this.env = 0;
    this.gateGain = 1;
    this.gateOpen = true;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || input.length === 0) return true;

    const bypass = parameters.bypass[0] >= 0.5;
    const semitones = parameters.semitones[0];
    const threshDb = parameters.gateThresholdDb[0];
    const releaseMs = parameters.gateReleaseMs[0];

    const numIn = input.length;
    const numOut = output.length;
    const frames = output[0].length;

    if (bypass) {
      for (let c = 0; c < numOut; c++) {
        const src = input[Math.min(c, numIn - 1)];
        output[c].set(src);
      }
      return true;
    }

    const useGate = threshDb > -79.5;
    const usePitch = Math.abs(semitones) >= 0.05;

    const openThresh = Math.pow(10, threshDb / 20);
    const closeThresh = openThresh * 0.63;
    const envCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.008));
    const attackCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.003));
    const releaseCoeff = Math.exp(-1 / Math.max(1, sampleRate * (Math.max(15, releaseMs) / 1000)));

    const pitchRatio = Math.pow(2, semitones / 12);
    const phaseStep = (1 - pitchRatio) / this.windowSize;

    for (let i = 0; i < frames; i++) {
      let peak = 0;
      for (let c = 0; c < numIn; c++) {
        const v = Math.abs(input[c][i]);
        if (v > peak) peak = v;
      }

      let g = 1;
      if (useGate) {
        this.env = envCoeff * this.env + (1 - envCoeff) * peak;
        if (!this.gateOpen && this.env >= openThresh) this.gateOpen = true;
        else if (this.gateOpen && this.env < closeThresh) this.gateOpen = false;
        const target = this.gateOpen ? 1 : 0;
        const coeff = target > this.gateGain ? attackCoeff : releaseCoeff;
        this.gateGain = coeff * this.gateGain + (1 - coeff) * target;
        g = this.gateGain;
      } else {
        this.gateGain = 1;
        this.gateOpen = true;
      }

      if (usePitch) {
        let p1 = this.phase;
        while (p1 < 0) p1 += 1;
        while (p1 >= 1) p1 -= 1;
        let p2 = p1 + 0.5;
        if (p2 >= 1) p2 -= 1;

        const d1 = p1 * this.windowSize;
        const d2 = p2 * this.windowSize;
        const w1 = 0.5 * (1 - Math.cos(2 * Math.PI * p1));
        const w2 = 0.5 * (1 - Math.cos(2 * Math.PI * p2));

        for (let c = 0; c < numOut; c++) {
          const chSrc = input[Math.min(c, numIn - 1)];
          const ring = this.rings[Math.min(c, 1)];
          ring[this.writeIdx] = chSrc[i] * g;

          let pos1 = this.writeIdx - d1;
          while (pos1 < 0) pos1 += this.bufSize;
          const a0 = Math.floor(pos1) % this.bufSize;
          const a1 = (a0 + 1) % this.bufSize;
          const fa = pos1 - Math.floor(pos1);
          const s1 = ring[a0] * (1 - fa) + ring[a1] * fa;

          let pos2 = this.writeIdx - d2;
          while (pos2 < 0) pos2 += this.bufSize;
          const b0 = Math.floor(pos2) % this.bufSize;
          const b1 = (b0 + 1) % this.bufSize;
          const fb = pos2 - Math.floor(pos2);
          const s2 = ring[b0] * (1 - fb) + ring[b1] * fb;

          output[c][i] = s1 * w1 + s2 * w2;
        }

        this.writeIdx = (this.writeIdx + 1) % this.bufSize;
        this.phase += phaseStep;
        if (this.phase >= 1) this.phase -= 1;
        if (this.phase < 0) this.phase += 1;
      } else {
        for (let c = 0; c < numOut; c++) {
          const chSrc = input[Math.min(c, numIn - 1)];
          const sample = chSrc[i] * g;
          this.rings[Math.min(c, 1)][this.writeIdx] = sample;
          output[c][i] = sample;
        }
        this.writeIdx = (this.writeIdx + 1) % this.bufSize;
      }
    }
    return true;
  }
}

registerProcessor('vm7-pitch-gate', VM7PitchGateProcessor);
`;

const PCM_RECORDER_WORKLET_CODE = `
class VM7PcmRecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0 && input[0].length > 0) {
      const ch0 = new Float32Array(input[0]);
      const ch1 = input.length > 1 ? new Float32Array(input[1]) : new Float32Array(input[0]);
      this.port.postMessage({ ch0, ch1 }, [ch0.buffer, ch1.buffer]);
    }
    return true;
  }
}
registerProcessor('vm7-pcm-recorder', VM7PcmRecorderProcessor);
`;

let pitchWorkletUrl: string | null = null;
let recWorkletUrl: string | null = null;

export function createPitchGateWorkletUrl(): string | null {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined') return null;
  if (!pitchWorkletUrl) {
    pitchWorkletUrl = URL.createObjectURL(
      new Blob([PITCH_GATE_WORKLET_CODE], { type: 'application/javascript' })
    );
  }
  return pitchWorkletUrl;
}

export function createPcmRecorderWorkletUrl(): string | null {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined') return null;
  if (!recWorkletUrl) {
    recWorkletUrl = URL.createObjectURL(
      new Blob([PCM_RECORDER_WORKLET_CODE], { type: 'application/javascript' })
    );
  }
  return recWorkletUrl;
}
