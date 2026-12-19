import { DEFAULT_DSP_PARAMS, MemoRecord } from '../types/audio';

function createFormantVoicePhrase(sampleRate: number, durationSec: number): Float32Array[] {
  const len = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(len);
  const right = new Float32Array(len);

  // Synthesize realistic voiced speech-like syllables with F1/F2 formants, breathiness, and pauses
  // Segments: [startSec, endSec, f0Start, f0End, f1, f2, amp]
  const syllables: Array<[number, number, number, number, number, number, number]> = [
    [0.25, 0.62, 132, 148, 650, 1250, 0.72],
    [0.68, 0.96, 152, 126, 480, 1950, 0.66],
    [1.12, 1.54, 142, 160, 720, 1180, 0.78],
    [1.62, 2.02, 158, 122, 520, 1780, 0.68],
    [2.38, 2.86, 136, 154, 610, 1450, 0.75],
    [2.94, 3.38, 150, 120, 440, 2100, 0.62],
    [3.55, 4.18, 144, 112, 680, 1320, 0.79],
    [4.42, 5.05, 130, 146, 560, 1680, 0.7],
  ];

  // Low-level room tone + breath noise
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 0) / 4294967296) * 2 - 1;
  };

  let p0 = 0;
  let p1 = 0;
  let p2 = 0;
  let p3 = 0;

  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    let sig = rand() * 0.0045; // subtle studio noise floor for testing gate/de-silence

    for (const [s0, s1, f0a, f0b, f1, f2, amp] of syllables) {
      if (t >= s0 && t <= s1) {
        const u = (t - s0) / (s1 - s0);
        const env = Math.sin(Math.PI * Math.pow(u, 0.75));
        const f0 = f0a + (f0b - f0a) * u;

        p0 += (2 * Math.PI * f0) / sampleRate;
        p1 += (2 * Math.PI * f1) / sampleRate;
        p2 += (2 * Math.PI * f2) / sampleRate;
        p3 += (2 * Math.PI * (f2 * 1.45)) / sampleRate;

        // Glottal pulse harmonics + formant resonance + slight sibilance
        const glottal =
          Math.sin(p0) * 0.45 +
          Math.sin(2 * p0) * 0.25 +
          Math.sin(3 * p0) * 0.14;
        const formants =
          Math.sin(p1) * 0.32 * (0.5 + 0.5 * Math.sin(p0)) +
          Math.sin(p2) * 0.18 * (0.5 + 0.5 * Math.sin(p0)) +
          Math.sin(p3) * 0.07;

        // Sibilant burst near end of syllable
        const sibEnv = u > 0.74 ? Math.sin(((u - 0.74) / 0.26) * Math.PI) : 0;
        const sib = (rand() - rand()) * 0.08 * sibEnv;

        sig += (glottal * 0.55 + formants * 0.75 + sib) * env * amp;
      }
    }

    // Gentle stereo width for headphone clarity
    left[i] = Math.max(-0.98, Math.min(0.98, sig * 0.96));
    right[i] = Math.max(-0.98, Math.min(0.98, sig * 0.94));
  }

  return [left, right];
}

function createFieldSynthMemo(sampleRate: number, durationSec: number): Float32Array[] {
  const len = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(len);
  const right = new Float32Array(len);

  // OP-1 Field inspired warm chord + tape pluck sequence
  const notes = [261.63, 329.63, 392.0, 493.88, 440.0, 349.23, 392.0, 523.25];
  const stepSec = durationSec / notes.length;

  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const stepIdx = Math.min(notes.length - 1, Math.floor(t / stepSec));
    const localT = t - stepIdx * stepSec;
    const freq = notes[stepIdx];
    const env = Math.exp(-localT * 3.6) * Math.min(1, localT / 0.012);

    // Subtle analog tape wow/flutter
    const wow = 1 + 0.0022 * Math.sin(2 * Math.PI * 1.4 * t);
    const f = freq * wow;

    const osc1 = Math.sin(2 * Math.PI * f * t) * 0.55;
    const osc2 = Math.sin(2 * Math.PI * f * 2 * t) * 0.22 * Math.exp(-localT * 5);
    const sub = Math.sin(2 * Math.PI * (f * 0.5) * t) * 0.28;

    const pan = Math.sin(stepIdx * 0.9) * 0.28;
    const val = (osc1 + osc2 + sub) * env * 0.68;

    left[i] = val * (1 - Math.max(0, pan));
    right[i] = val * (1 + Math.min(0, pan));
  }

  return [left, right];
}

export function createDemoMemos(): MemoRecord[] {
  const sr = 48000;
  const now = Date.now();
  const voiceDur = 5.4;
  const synthDur = 4.8;

  return [
    {
      id: 'demo-reel-001',
      reelNumber: 1,
      title: 'VOICE & FORMANT CHECK',
      createdAt: now - 1000 * 60 * 18,
      sampleRate: sr,
      channels: createFormantVoicePhrase(sr, voiceDur),
      durationSec: voiceDur,
      inSec: 0,
      outSec: voiceDur,
      fadeInSec: 0,
      fadeOutSec: 0,
      cues: [
        { id: 'c1', label: 'M1', timeSec: 1.12, color: '#2D7FF9' },
        { id: 'c2', label: 'M2', timeSec: 2.38, color: '#FF4D00' },
        { id: 'c3', label: 'M3', timeSec: 3.55, color: '#F5A623' },
      ],
      dsp: { ...DEFAULT_DSP_PARAMS },
      favorite: true,
      sourceInfo: '48kHz / 32f STUDIO DEMO',
    },
    {
      id: 'demo-reel-002',
      reelNumber: 2,
      title: 'OP-FIELD TAPE SKETCH',
      createdAt: now - 1000 * 60 * 5,
      sampleRate: sr,
      channels: createFieldSynthMemo(sr, synthDur),
      durationSec: synthDur,
      inSec: 0,
      outSec: synthDur,
      fadeInSec: 0,
      fadeOutSec: 0,
      cues: [
        { id: 'c4', label: 'M1', timeSec: 1.2, color: '#2D7FF9' },
        { id: 'c5', label: 'M2', timeSec: 3.0, color: '#F5A623' },
      ],
      dsp: {
        ...DEFAULT_DSP_PARAMS,
        tapeDrive: 24,
        reverbModel: 'plate',
        reverbMix: 18,
      },
      favorite: false,
      sourceInfo: '48kHz / 32f SYNTH MEMO',
    },
  ];
}
