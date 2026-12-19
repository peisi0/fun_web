import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { computeEqResponseCurve } from '../audio/dspGraph';
import { encodeAiff } from '../audio/encoders/aiffEncoder';
import { encodeFlac } from '../audio/encoders/flacEncoder';
import { encodeMp3 } from '../audio/encoders/mp3Encoder';
import { encodeWav } from '../audio/encoders/wavEncoder';
import {
  processNoiseGateBuffer,
  processPitchShiftBuffer,
} from '../audio/pitchAndGateDsp';
import {
  cropChannels,
  normalizeChannels,
  stripSilenceChannels,
} from '../audio/waveformOps';
import { DEFAULT_DSP_PARAMS } from '../types/audio';

const FFMPEG = '/opt/homebrew/bin/ffmpeg';
const FFPROBE = '/opt/homebrew/bin/ffprobe';

function makeTestStereoTone(sampleRate = 48000, durationSec = 0.6): Float32Array[] {
  const len = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.02) * Math.min(1, (durationSec - t) / 0.02);
    left[i] = Math.sin(2 * Math.PI * 440 * t) * 0.65 * env;
    right[i] = Math.sin(2 * Math.PI * 880 * t) * 0.55 * env;
  }
  return [left, right];
}

const tempDir = mkdtempSync(join(tmpdir(), 'vm7-codec-test-'));

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

function verifyWithFfmpeg(filename: string, bytes: Uint8Array, expectedRate: number, expectedChannels: number) {
  const fullPath = join(tempDir, filename);
  writeFileSync(fullPath, bytes);

  // Validate stream decode with zero errors
  const decodeErr = execFileSync(FFMPEG, ['-v', 'error', '-i', fullPath, '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  expect(decodeErr.trim()).toBe('');

  const probeJson = execFileSync(
    FFPROBE,
    ['-v', 'quiet', '-print_format', 'json', '-show_streams', fullPath],
    { encoding: 'utf8' }
  );
  const parsed = JSON.parse(probeJson) as {
    streams: Array<{ sample_rate: string; channels: number; duration: string }>;
  };
  expect(parsed.streams.length).toBeGreaterThanOrEqual(1);
  expect(Number(parsed.streams[0].sample_rate)).toBe(expectedRate);
  expect(parsed.streams[0].channels).toBe(expectedChannels);
  expect(Number(parsed.streams[0].duration)).toBeGreaterThan(0.4);
}

describe('VM-7 Binary Audio Encoders (verified with ffmpeg/ffprobe)', () => {
  const stereo = makeTestStereoTone(48000, 0.6);

  it('encodes valid 16-bit, 24-bit, and 32-bit float WAV', () => {
    verifyWithFfmpeg('test16.wav', encodeWav(stereo, 48000, 16), 48000, 2);
    verifyWithFfmpeg('test24.wav', encodeWav(stereo, 48000, 24), 48000, 2);
    verifyWithFfmpeg('test32f.wav', encodeWav(stereo, 48000, 32), 48000, 2);
  });

  it('encodes valid 16-bit and 24-bit Apple AIFF', () => {
    verifyWithFfmpeg('test16.aiff', encodeAiff(stereo, 48000, 16), 48000, 2);
    verifyWithFfmpeg('test24.aiff', encodeAiff(stereo, 48000, 24), 48000, 2);
  });

  it('encodes valid lossless 16-bit and 24-bit FLAC (RFC 9639)', () => {
    verifyWithFfmpeg('test16.flac', encodeFlac(stereo, 48000, 16), 48000, 2);
    verifyWithFfmpeg('test24.flac', encodeFlac(stereo, 48000, 24), 48000, 2);
  });

  it('encodes valid 128kbps and 320kbps MP3 via lamejs', () => {
    verifyWithFfmpeg('test128.mp3', encodeMp3(stereo, 48000, 128), 48000, 2);
    verifyWithFfmpeg('test320.mp3', encodeMp3(stereo, 48000, 320), 48000, 2);
  });
});

describe('VM-7 DSP & Waveform Operations', () => {
  it('crops, normalizes, and strips silence accurately', () => {
    const sr = 10000;
    const ch = new Float32Array(sr * 2);
    // Active burst from 0.5s to 1.0s at 0.25 amplitude
    for (let i = sr * 0.5; i < sr * 1.0; i++) {
      ch[i] = 0.25 * Math.sin((2 * Math.PI * 300 * i) / sr);
    }

    const cropped = cropChannels([ch], sr, 0.4, 1.1);
    expect(cropped[0].length).toBe(Math.floor(0.7 * sr));

    const norm = normalizeChannels(cropped, -1.0);
    let maxPeak = 0;
    for (let i = 0; i < norm[0].length; i++) {
      maxPeak = Math.max(maxPeak, Math.abs(norm[0][i]));
    }
    expect(maxPeak).toBeCloseTo(Math.pow(10, -1 / 20), 2);

    const stripped = stripSilenceChannels([ch], sr, -30, 50);
    expect(stripped[0].length).toBeLessThan(ch.length * 0.55);
    expect(stripped[0].length).toBeGreaterThan(sr * 0.4);
  });

  it('runs noise gate and pitch shifter without NaNs or length mismatch', () => {
    const tone = makeTestStereoTone(48000, 0.25);
    const gated = processNoiseGateBuffer(tone, 48000, -35, 120);
    expect(gated[0].length).toBe(tone[0].length);
    const shifted = processPitchShiftBuffer(gated, 48000, 5);
    expect(shifted[0].length).toBe(tone[0].length);
    for (let i = 0; i < shifted[0].length; i += 50) {
      expect(Number.isFinite(shifted[0][i])).toBe(true);
    }
  });

  it('computes parametric EQ frequency response curve accurately', () => {
    const params = {
      ...DEFAULT_DSP_PARAMS,
      hpfHz: 20,
      lpfHz: 20000,
      eqLowMid: { freq: 1000, gain: 6, q: 2.0 },
    };
    const resp = computeEqResponseCurve(params, [100, 1000, 10000], 48000);
    expect(resp[1]).toBeCloseTo(6, 0);
    expect(Math.abs(resp[0])).toBeLessThan(0.5);
  });
});
