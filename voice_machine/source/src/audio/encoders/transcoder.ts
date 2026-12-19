import { ExportOptions, ExportResult, MemoRecord } from '../../types/audio';
import { buildDspChain } from '../dspGraph';
import { processNoiseGateBuffer, processPitchShiftBuffer } from '../pitchAndGateDsp';
import { applyFadesToChannels, cropChannels } from '../waveformOps';
import { encodeAiff } from './aiffEncoder';
import { encodeFlac } from './flacEncoder';
import { encodeMp3 } from './mp3Encoder';
import { encodeM4aAac, encodeWebmOpus } from './webCodecsEncoder';
import { encodeWav } from './wavEncoder';

function mixToMono(channels: Float32Array[]): Float32Array[] {
  if (channels.length <= 1) return channels;
  const len = channels[0].length;
  const mono = new Float32Array(len);
  const inv = 1 / channels.length;
  for (let i = 0; i < len; i++) {
    let sum = 0;
    for (let c = 0; c < channels.length; c++) sum += channels[c][i];
    mono[i] = sum * inv;
  }
  return [mono];
}

function sanitizeFilename(name: string): string {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5 ]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 48) || 'vm7_memo';
}

export async function transcodeMemo(
  memo: MemoRecord,
  options: ExportOptions,
  onProgress?: (pct: number, stage: string) => void
): Promise<ExportResult> {
  onProgress?.(8, 'PREPARING TAPE BUFFER');

  let workChannels = options.useTrimAndFades
    ? cropChannels(memo.channels, memo.sampleRate, memo.inSec, memo.outSec)
    : memo.channels.map((ch) => ch.slice());

  if (options.useTrimAndFades && (memo.fadeInSec > 0 || memo.fadeOutSec > 0)) {
    workChannels = applyFadesToChannels(
      workChannels,
      memo.sampleRate,
      memo.fadeInSec,
      memo.fadeOutSec
    );
  }

  let effectiveSampleRate = memo.sampleRate;
  const speed = options.bakeDsp ? Math.max(0.5, Math.min(2.0, memo.dsp.speed)) : 1.0;

  if (options.bakeDsp) {
    onProgress?.(22, 'GATE & PITCH DSP');
    if (memo.dsp.noiseGateDb > -79.5) {
      workChannels = processNoiseGateBuffer(
        workChannels,
        effectiveSampleRate,
        memo.dsp.noiseGateDb,
        memo.dsp.gateReleaseMs
      );
    }

    const effectivePitch = memo.dsp.tapeLink ? 0 : memo.dsp.pitchSemitones;
    if (Math.abs(effectivePitch) >= 0.05) {
      workChannels = processPitchShiftBuffer(workChannels, effectiveSampleRate, effectivePitch);
    }
  }

  // Determine codec-safe target sample rate
  let targetRate: number = options.sampleRate;
  if (options.format === 'mp3' && targetRate === 96000) {
    targetRate = 48000;
  } else if (options.format === 'm4a' && targetRate === 96000) {
    targetRate = 48000;
  } else if (options.format === 'webm') {
    targetRate = 48000;
  }

  onProgress?.(44, 'OFFLINE MASTERING GRAPH');
  const sourceFrames = workChannels[0].length;
  const outDurationSec = Math.max(0.05, sourceFrames / effectiveSampleRate / speed);
  const outFrames = Math.max(1, Math.ceil(outDurationSec * targetRate));
  const numOutChannels = options.mono ? 1 : Math.min(2, Math.max(1, workChannels.length));

  const offline = new OfflineAudioContext(numOutChannels, outFrames, targetRate);
  const audioBuf = offline.createBuffer(workChannels.length, sourceFrames, effectiveSampleRate);
  for (let c = 0; c < workChannels.length; c++) {
    audioBuf.copyToChannel(new Float32Array(workChannels[c]), c);
  }

  const srcNode = offline.createBufferSource();
  srcNode.buffer = audioBuf;
  srcNode.playbackRate.value = speed;

  if (options.bakeDsp) {
    const chain = buildDspChain(offline, memo.dsp, false);
    srcNode.connect(chain.input);
    chain.output.connect(offline.destination);
  } else {
    srcNode.connect(offline.destination);
  }

  srcNode.start(0);
  const renderedBuffer = await offline.startRendering();

  onProgress?.(72, `ENCODING ${options.format.toUpperCase()}`);
  let finalChannels: Float32Array[] = [];
  for (let c = 0; c < renderedBuffer.numberOfChannels; c++) {
    finalChannels.push(renderedBuffer.getChannelData(c));
  }
  if (options.mono || (options.bakeDsp && memo.dsp.monoSum)) {
    finalChannels = mixToMono(finalChannels);
  }

  let bytes: Uint8Array;
  let mimeType = 'audio/wav';
  let ext: string = options.format;

  switch (options.format) {
    case 'wav': {
      bytes = encodeWav(finalChannels, targetRate, options.bitDepth);
      mimeType = 'audio/wav';
      break;
    }
    case 'aiff': {
      const aiffDepth = options.bitDepth === 32 ? 24 : options.bitDepth;
      bytes = encodeAiff(finalChannels, targetRate, aiffDepth);
      mimeType = 'audio/aiff';
      break;
    }
    case 'flac': {
      const flacDepth = options.bitDepth === 32 ? 24 : options.bitDepth;
      bytes = encodeFlac(finalChannels, targetRate, flacDepth);
      mimeType = 'audio/flac';
      break;
    }
    case 'mp3': {
      bytes = encodeMp3(finalChannels, targetRate, options.bitrateKbps);
      mimeType = 'audio/mpeg';
      break;
    }
    case 'm4a': {
      bytes = await encodeM4aAac(finalChannels, targetRate, options.bitrateKbps);
      mimeType = 'audio/mp4';
      break;
    }
    case 'webm': {
      bytes = await encodeWebmOpus(finalChannels, targetRate, options.bitrateKbps);
      mimeType = 'audio/webm';
      break;
    }
  }

  onProgress?.(100, 'DONE');
  const safeName = sanitizeFilename(memo.title);
  const reelStr = String(memo.reelNumber).padStart(3, '0');
  const filename = `VM7_${reelStr}_${safeName}.${ext}`;
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });

  return {
    blob,
    filename,
    mimeType,
    durationSec: outDurationSec,
    sizeBytes: blob.size,
  };
}

async function exportViaIosNativeBridge(result: ExportResult): Promise<boolean> {
  try {
    const wk = (
      window as unknown as {
        webkit?: { messageHandlers?: { vm7Export?: { postMessage: (msg: unknown) => void } } };
      }
    ).webkit;
    if (!wk?.messageHandlers?.vm7Export) {
      return false;
    }

    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const str = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = str.indexOf(',');
        resolve(commaIdx >= 0 ? str.slice(commaIdx + 1) : str);
      };
      reader.onerror = () => reject(reader.error ?? new Error('Base64 encode failed'));
      reader.readAsDataURL(result.blob);
    });

    wk.messageHandlers.vm7Export.postMessage({
      filename: result.filename,
      mimeType: result.mimeType,
      base64,
    });
    return true;
  } catch {
    return false;
  }
}

export function triggerDownload(result: ExportResult) {
  void exportViaIosNativeBridge(result).then((handled) => {
    if (handled) return;
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
}

export async function shareExportedFile(result: ExportResult): Promise<boolean> {
  if (await exportViaIosNativeBridge(result)) {
    return true;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const file = new File([result.blob], result.filename, { type: result.mimeType });
      if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
        return false;
      }
      await navigator.share({
        title: result.filename,
        files: [file],
      });
      return true;
    }
  } catch {
    // User cancelled or share unsupported
  }
  return false;
}
