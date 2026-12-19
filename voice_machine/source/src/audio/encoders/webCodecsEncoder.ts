import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from 'webm-muxer';

export async function isWebCodecsAudioSupported(
  codec: 'mp4a.40.2' | 'opus',
  sampleRate: number,
  numberOfChannels: number,
  bitrateBps: number
): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioEncoder.isConfigSupported !== 'function') {
    return false;
  }
  try {
    const res = await AudioEncoder.isConfigSupported({
      codec,
      sampleRate,
      numberOfChannels,
      bitrate: bitrateBps,
    });
    return Boolean(res.supported);
  } catch {
    return false;
  }
}

async function encodeWithWebCodecs(
  channels: Float32Array[],
  sampleRate: number,
  codec: 'mp4a.40.2' | 'opus',
  bitrateBps: number,
  onChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void
) {
  const numChannels = channels.length;
  const totalSamples = channels[0].length;
  const blockFrames = 1024;

  let encodeError: Error | null = null;
  const encoder = new AudioEncoder({
    output: onChunk,
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec,
    sampleRate,
    numberOfChannels: numChannels,
    bitrate: bitrateBps,
  });

  for (let offset = 0; offset < totalSamples; offset += blockFrames) {
    if (encodeError) throw encodeError;
    const frames = Math.min(blockFrames, totalSamples - offset);
    const planar = new Float32Array(frames * numChannels);
    for (let c = 0; c < numChannels; c++) {
      planar.set(channels[c].subarray(offset, offset + frames), c * frames);
    }

    const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels: numChannels,
      timestamp: timestampUs,
      data: planar,
    });
    encoder.encode(audioData);
    audioData.close();
  }

  await encoder.flush();
  encoder.close();
  if (encodeError) throw encodeError;
}

export async function encodeM4aAac(
  channels: Float32Array[],
  sampleRate: number,
  bitrateKbps: 128 | 192 | 256 | 320
): Promise<Uint8Array> {
  const numChannels = channels.length;
  const sr = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000].includes(sampleRate)
    ? sampleRate
    : 48000;
  const bitrateBps = bitrateKbps * 1000;

  const supported = await isWebCodecsAudioSupported('mp4a.40.2', sr, numChannels, bitrateBps);
  if (!supported) {
    throw new Error('AAC (M4A) encoding via WebCodecs is not supported in this browser runtime.');
  }

  const target = new Mp4Target();
  const muxer = new Mp4Muxer({
    target,
    audio: {
      codec: 'aac',
      numberOfChannels: numChannels,
      sampleRate: sr,
    },
    fastStart: 'in-memory',
  });

  await encodeWithWebCodecs(channels, sr, 'mp4a.40.2', bitrateBps, (chunk, meta) => {
    muxer.addAudioChunk(chunk, meta);
  });

  muxer.finalize();
  return new Uint8Array(target.buffer);
}

export async function encodeWebmOpus(
  channels: Float32Array[],
  sampleRate: number,
  bitrateKbps: 128 | 192 | 256 | 320
): Promise<Uint8Array> {
  const numChannels = channels.length;
  const sr = [8000, 12000, 16000, 24000, 48000].includes(sampleRate) ? sampleRate : 48000;
  const bitrateBps = bitrateKbps * 1000;

  const supported = await isWebCodecsAudioSupported('opus', sr, numChannels, bitrateBps);
  if (!supported) {
    throw new Error('Opus (WEBM) encoding via WebCodecs is not supported in this browser runtime.');
  }

  const target = new WebmTarget();
  const muxer = new WebmMuxer({
    target,
    audio: {
      codec: 'A_OPUS',
      numberOfChannels: numChannels,
      sampleRate: sr,
    },
  });

  await encodeWithWebCodecs(channels, sr, 'opus', bitrateBps, (chunk, meta) => {
    muxer.addAudioChunk(chunk, meta);
  });

  muxer.finalize();
  return new Uint8Array(target.buffer);
}
