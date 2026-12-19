import { DspParams, MemoRecord } from '../types/audio';
import { buildDspChain, DspChainNodes } from './dspGraph';
import {
  createPcmRecorderWorkletUrl,
  createPitchGateWorkletUrl,
} from './pitchAndGateDsp';
import { reverseChannels } from './waveformOps';

export interface MeterTelemetry {
  peakL: number;
  peakR: number;
  rmsL: number;
  rmsR: number;
  clipped: boolean;
  compReductionDb: number;
  fftBins: Uint8Array;
  recWaveSample: number;
}

class VoiceMachineAudioEngine {
  private ctx: AudioContext | null = null;
  private chain: DspChainNodes | null = null;
  private pitchGateNode: AudioWorkletNode | null = null;
  private workletReady = false;

  private splitter: ChannelSplitterNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private fftAnalyser: AnalyserNode | null = null;
  private monitorGainNode: GainNode | null = null;
  private monitorVolume = 1.0;
  private eqSoloState: { enabled: boolean; freqHz: number; q: number } = {
    enabled: false,
    freqHz: 1000,
    q: 1.4,
  };

  private forwardBuffer: AudioBuffer | null = null;
  private reverseBuffer: AudioBuffer | null = null;
  private loadedMemoId: string | null = null;
  private loadedMemoVersion = '';

  private activeSource: AudioBufferSourceNode | null = null;
  private isPlayingState = false;
  private isRecordingState = false;
  private playDirection: 1 | -1 = 1;
  private currentPlaybackRate = 1.0;

  private playheadSec = 0;
  private lastTickPerf = 0;
  private inSec = 0;
  private outSec = 0;
  private loopEnabled = false;
  private clipLatch = false;

  // Recording state
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private recHpfNode: BiquadFilterNode | null = null;
  private recWorkletNode: AudioWorkletNode | null = null;
  private recScriptNode: ScriptProcessorNode | null = null;
  private recChunksL: Float32Array[] = [];
  private recChunksR: Float32Array[] = [];
  private recSampleCount = 0;
  private recLatestSample = 0;

  private currentParams: DspParams | null = null;
  private bypassed = false;

  private fftBuf = new Uint8Array(256);
  private timeBufL = new Float32Array(512);
  private timeBufR = new Float32Array(512);

  private setIosAudioSession(mode: 'playback' | 'play-and-record') {
    try {
      const nav = navigator as unknown as {
        audioSession?: { type: string };
      };
      if (nav.audioSession) {
        nav.audioSession.type = mode;
      }
    } catch {
      // Ignore if unsupported
    }
  }

  async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.setIosAudioSession('playback');
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.chain) {
      const defaultP = this.currentParams;
      if (defaultP) {
        await this.setupGraph(defaultP, this.bypassed);
      }
    }

    return this.ctx;
  }

  private async setupGraph(params: DspParams, bypassed: boolean) {
    if (!this.ctx) return;

    this.chain = buildDspChain(this.ctx, params, bypassed);

    // Try loading pitch+gate AudioWorklet
    if (!this.workletReady && this.ctx.audioWorklet) {
      try {
        const url = createPitchGateWorkletUrl();
        if (url) {
          await this.ctx.audioWorklet.addModule(url);
          this.workletReady = true;
        }
      } catch {
        this.workletReady = false;
      }
    }

    if (this.workletReady && !this.pitchGateNode) {
      try {
        this.pitchGateNode = new AudioWorkletNode(this.ctx, 'vm7-pitch-gate', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
      } catch {
        this.pitchGateNode = null;
      }
    }

    this.splitter = this.ctx.createChannelSplitter(2);
    this.analyserL = this.ctx.createAnalyser();
    this.analyserR = this.ctx.createAnalyser();
    this.fftAnalyser = this.ctx.createAnalyser();
    this.monitorGainNode = this.ctx.createGain();
    this.monitorGainNode.gain.value = this.monitorVolume;

    this.analyserL.fftSize = 512;
    this.analyserR.fftSize = 512;
    this.fftAnalyser.fftSize = 512;
    this.fftAnalyser.smoothingTimeConstant = 0.72;

    if (this.pitchGateNode) {
      this.pitchGateNode.connect(this.chain.input);
    }

    this.chain.output.connect(this.monitorGainNode);
    this.monitorGainNode.connect(this.ctx.destination);
    this.chain.output.connect(this.fftAnalyser);
    this.chain.output.connect(this.splitter);
    this.splitter.connect(this.analyserL, 0);
    this.splitter.connect(this.analyserR, 1);

    this.fftBuf = new Uint8Array(this.fftAnalyser.frequencyBinCount);
    this.updateDspParams(params, bypassed);
    this.chain.setSoloAudition(
      this.eqSoloState.enabled,
      this.eqSoloState.freqHz,
      this.eqSoloState.q,
      this.ctx
    );
  }

  async loadMemo(memo: MemoRecord) {
    const ctx = await this.ensureContext();
    if (!this.chain) {
      await this.setupGraph(memo.dsp, this.bypassed);
    }

    const version = `${memo.id}:${memo.sampleRate}:${memo.channels[0]?.length ?? 0}:${memo.durationSec}`;
    if (this.loadedMemoId === memo.id && this.loadedMemoVersion === version && this.forwardBuffer) {
      this.inSec = memo.inSec;
      this.outSec = memo.outSec;
      this.updateDspParams(memo.dsp, this.bypassed);
      return;
    }

    this.stopSourceOnly();
    this.loadedMemoId = memo.id;
    this.loadedMemoVersion = version;
    this.inSec = memo.inSec;
    this.outSec = memo.outSec;
    this.playheadSec = Math.max(memo.inSec, Math.min(memo.outSec, this.playheadSec));
    if (this.playheadSec >= memo.outSec) {
      this.playheadSec = memo.inSec;
    }

    const chCount = Math.max(1, memo.channels.length);
    const frameCount = Math.max(1, memo.channels[0]?.length ?? 1);

    const fwd = ctx.createBuffer(chCount, frameCount, memo.sampleRate);
    const revChs = reverseChannels(memo.channels);
    const rev = ctx.createBuffer(chCount, frameCount, memo.sampleRate);

    for (let c = 0; c < chCount; c++) {
      fwd.copyToChannel(new Float32Array(memo.channels[c]), c);
      rev.copyToChannel(new Float32Array(revChs[c]), c);
    }

    this.forwardBuffer = fwd;
    this.reverseBuffer = rev;
    this.updateDspParams(memo.dsp, this.bypassed);
  }

  updateDspParams(params: DspParams, bypassed: boolean) {
    this.currentParams = params;
    this.bypassed = bypassed;
    if (!this.ctx) return;

    if (this.chain) {
      this.chain.updateParams(params, bypassed, this.ctx);
    }

    if (this.pitchGateNode) {
      const now = this.ctx.currentTime;
      const pMap = this.pitchGateNode.parameters;
      const effectivePitch = params.tapeLink ? 0 : params.pitchSemitones;
      pMap.get('bypass')?.setValueAtTime(bypassed ? 1 : 0, now);
      pMap.get('semitones')?.setValueAtTime(effectivePitch, now);
      pMap.get('gateThresholdDb')?.setValueAtTime(params.noiseGateDb, now);
      pMap.get('gateReleaseMs')?.setValueAtTime(params.gateReleaseMs, now);
    }

    if (this.isPlayingState && this.activeSource && this.playDirection === 1) {
      const rate = bypassed ? 1.0 : Math.max(0.25, Math.min(3.0, params.speed));
      this.currentPlaybackRate = rate;
      this.activeSource.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.015);
    }
  }

  setMonitorVolume(vol: number) {
    this.monitorVolume = Math.max(0, Math.min(1.25, vol));
    if (this.monitorGainNode && this.ctx) {
      this.monitorGainNode.gain.setTargetAtTime(this.monitorVolume, this.ctx.currentTime, 0.012);
    }
  }

  setEqSolo(enabled: boolean, freqHz: number, q: number) {
    this.eqSoloState = { enabled, freqHz, q };
    if (this.chain && this.ctx) {
      this.chain.setSoloAudition(enabled, freqHz, q, this.ctx);
    }
  }

  setLoop(enabled: boolean, inSec: number, outSec: number) {
    this.loopEnabled = enabled;
    this.inSec = inSec;
    this.outSec = outSec;
  }

  getPlayhead(): number {
    if (!this.isPlayingState) {
      return this.playheadSec;
    }
    const now = performance.now();
    const dt = (now - this.lastTickPerf) / 1000;
    this.lastTickPerf = now;

    const dur = this.forwardBuffer?.duration ?? 0;
    if (dur <= 0) return this.playheadSec;

    let next = this.playheadSec + dt * this.currentPlaybackRate * this.playDirection;

    if (this.playDirection === 1) {
      const endBound = this.outSec > this.inSec + 0.02 ? this.outSec : dur;
      if (next >= endBound) {
        if (this.loopEnabled) {
          next = this.inSec;
          this.restartSourceAt(next, 1, this.currentPlaybackRate);
        } else {
          next = endBound;
          this.pause();
        }
      }
    } else {
      const startBound = this.inSec >= 0 ? this.inSec : 0;
      if (next <= startBound) {
        next = startBound;
        this.pause();
      }
    }

    this.playheadSec = next;
    return next;
  }

  setPlayhead(sec: number) {
    const dur = this.forwardBuffer?.duration ?? 0;
    this.playheadSec = Math.max(0, Math.min(dur, sec));
    if (this.isPlayingState) {
      this.restartSourceAt(this.playheadSec, this.playDirection, this.currentPlaybackRate);
    }
  }

  private stopSourceOnly() {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.activeSource = null;
    }
  }

  private restartSourceAt(positionSec: number, direction: 1 | -1, rate: number) {
    if (!this.ctx || !this.chain || !this.forwardBuffer || !this.reverseBuffer) return;

    this.stopSourceOnly();
    const src = this.ctx.createBufferSource();
    const absRate = Math.max(0.12, Math.min(4.0, Math.abs(rate)));

    if (direction === 1) {
      src.buffer = this.forwardBuffer;
      const offset = Math.max(0, Math.min(this.forwardBuffer.duration - 0.005, positionSec));
      src.playbackRate.setValueAtTime(absRate, this.ctx.currentTime);
      src.start(0, offset);
    } else {
      src.buffer = this.reverseBuffer;
      const revOffset = Math.max(
        0,
        Math.min(this.reverseBuffer.duration - 0.005, this.reverseBuffer.duration - positionSec)
      );
      src.playbackRate.setValueAtTime(absRate, this.ctx.currentTime);
      src.start(0, revOffset);
    }

    if (this.pitchGateNode) {
      src.connect(this.pitchGateNode);
    } else {
      src.connect(this.chain.input);
    }

    this.activeSource = src;
    this.playDirection = direction;
    this.currentPlaybackRate = absRate;
    this.playheadSec = positionSec;
    this.lastTickPerf = performance.now();
  }

  async play(memo: MemoRecord, fromSec?: number) {
    await this.loadMemo(memo);
    if (!this.forwardBuffer) return;

    const startAt =
      fromSec !== undefined
        ? fromSec
        : this.playheadSec >= this.outSec - 0.03
          ? this.inSec
          : this.playheadSec;

    const rate = this.bypassed ? 1.0 : Math.max(0.25, Math.min(3.0, memo.dsp.speed));
    this.isPlayingState = true;
    this.restartSourceAt(startAt, 1, rate);
  }

  pause() {
    this.stopSourceOnly();
    this.isPlayingState = false;
  }

  stop() {
    this.stopSourceOnly();
    this.isPlayingState = false;
    this.playheadSec = this.inSec;
  }

  isPlaying(): boolean {
    return this.isPlayingState;
  }

  isRecording(): boolean {
    return this.isRecordingState;
  }

  // Varispeed scrub / TP-7 flywheel / left rocker control
  async scrubAtRate(memo: MemoRecord, signedRate: number) {
    await this.loadMemo(memo);
    if (Math.abs(signedRate) < 0.08) {
      this.pause();
      return;
    }

    const dir: 1 | -1 = signedRate >= 0 ? 1 : -1;
    const absRate = Math.max(0.15, Math.min(3.5, Math.abs(signedRate)));

    // Sync playhead before adjusting
    const cur = this.getPlayhead();
    if (!this.isPlayingState || dir !== this.playDirection) {
      this.isPlayingState = true;
      this.restartSourceAt(cur, dir, absRate);
    } else if (this.activeSource && this.ctx) {
      this.currentPlaybackRate = absRate;
      this.activeSource.playbackRate.setTargetAtTime(absRate, this.ctx.currentTime, 0.015);
    }
  }

  // Live 32-bit float PCM recording
  async startRecording(deviceId?: string, recordHpf80Hz = true): Promise<number> {
    this.stop();
    this.setIosAudioSession('play-and-record');
    const ctx = await this.ensureContext();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone API unavailable in this context (requires HTTPS or localhost).');
    }

    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 2,
      },
    };

    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.micStream = stream;
    this.micSource = ctx.createMediaStreamSource(stream);

    this.recHpfNode = ctx.createBiquadFilter();
    this.recHpfNode.type = 'highpass';
    this.recHpfNode.frequency.value = recordHpf80Hz ? 80 : 12;

    this.recChunksL = [];
    this.recChunksR = [];
    this.recSampleCount = 0;
    this.recLatestSample = 0;
    this.isRecordingState = true;

    const pushChunk = (ch0: Float32Array, ch1: Float32Array) => {
      if (!this.isRecordingState) return;
      this.recChunksL.push(ch0);
      this.recChunksR.push(ch1);
      this.recSampleCount += ch0.length;
      let peak = 0;
      for (let i = 0; i < ch0.length; i += 4) {
        const a = Math.abs(ch0[i]);
        if (a > peak) peak = a;
      }
      this.recLatestSample = peak;
    };

    // Connect mic -> hpf -> analyserL/R (for metering, NOT destination to avoid feedback)
    this.micSource.connect(this.recHpfNode);
    if (this.analyserL && this.fftAnalyser) {
      this.recHpfNode.connect(this.analyserL);
      this.recHpfNode.connect(this.fftAnalyser);
    }

    let usedWorklet = false;
    if (ctx.audioWorklet) {
      try {
        const url = createPcmRecorderWorkletUrl();
        if (url) {
          await ctx.audioWorklet.addModule(url);
          const node = new AudioWorkletNode(ctx, 'vm7-pcm-recorder');
          node.port.onmessage = (ev) => {
            const { ch0, ch1 } = ev.data as { ch0: Float32Array; ch1: Float32Array };
            pushChunk(ch0, ch1);
          };
          this.recHpfNode.connect(node);
          // Connect silently to destination so WebAudio keeps pulling audio graph
          const silent = ctx.createGain();
          silent.gain.value = 0;
          node.connect(silent);
          silent.connect(ctx.destination);
          this.recWorkletNode = node;
          usedWorklet = true;
        }
      } catch {
        usedWorklet = false;
      }
    }

    if (!usedWorklet) {
      const sp = ctx.createScriptProcessor(2048, 2, 2);
      sp.onaudioprocess = (ev) => {
        const in0 = ev.inputBuffer.getChannelData(0);
        const in1 =
          ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : in0;
        pushChunk(new Float32Array(in0), new Float32Array(in1));
      };
      this.recHpfNode.connect(sp);
      const silent = ctx.createGain();
      silent.gain.value = 0;
      sp.connect(silent);
      silent.connect(ctx.destination);
      this.recScriptNode = sp;
    }

    return ctx.sampleRate;
  }

  stopRecording(): { sampleRate: number; channels: Float32Array[]; durationSec: number } | null {
    if (!this.isRecordingState || !this.ctx) return null;
    this.isRecordingState = false;

    const sr = this.ctx.sampleRate;
    const total = this.recSampleCount;
    const left = new Float32Array(total);
    const right = new Float32Array(total);

    let offset = 0;
    for (let i = 0; i < this.recChunksL.length; i++) {
      left.set(this.recChunksL[i], offset);
      right.set(this.recChunksR[i], offset);
      offset += this.recChunksL[i].length;
    }

    this.recWorkletNode?.disconnect();
    this.recScriptNode?.disconnect();
    this.recHpfNode?.disconnect();
    this.micSource?.disconnect();
    this.micStream?.getTracks().forEach((t) => t.stop());

    this.recWorkletNode = null;
    this.recScriptNode = null;
    this.recHpfNode = null;
    this.micSource = null;
    this.micStream = null;
    this.recChunksL = [];
    this.recChunksR = [];
    this.setIosAudioSession('playback');

    if (total < Math.floor(sr * 0.08)) {
      return null;
    }

    return {
      sampleRate: sr,
      channels: [left, right],
      durationSec: total / sr,
    };
  }

  getRecordingElapsedSec(): number {
    if (!this.ctx || !this.isRecordingState) return 0;
    return this.recSampleCount / this.ctx.sampleRate;
  }

  clearClipLatch() {
    this.clipLatch = false;
  }

  getTelemetry(): MeterTelemetry {
    let peakL = 0;
    let peakR = 0;
    let rmsL = 0;
    let rmsR = 0;

    if ((this.isPlayingState || this.isRecordingState) && this.analyserL && this.analyserR) {
      this.analyserL.getFloatTimeDomainData(this.timeBufL);
      this.analyserR.getFloatTimeDomainData(this.timeBufR);

      let sumL = 0;
      let sumR = 0;
      for (let i = 0; i < this.timeBufL.length; i++) {
        const l = Math.abs(this.timeBufL[i]);
        const r = Math.abs(this.timeBufR[i]);
        if (l > peakL) peakL = l;
        if (r > peakR) peakR = r;
        sumL += l * l;
        sumR += r * r;
      }
      rmsL = Math.sqrt(sumL / this.timeBufL.length);
      rmsR = Math.sqrt(sumR / this.timeBufR.length);

      if (this.isRecordingState) {
        peakR = peakL;
        rmsR = rmsL;
      }

      if (peakL >= 0.985 || peakR >= 0.985) {
        this.clipLatch = true;
      }
    }

    if (this.fftAnalyser) {
      if (this.isPlayingState || this.isRecordingState) {
        this.fftAnalyser.getByteFrequencyData(this.fftBuf);
      } else {
        for (let i = 0; i < this.fftBuf.length; i++) {
          this.fftBuf[i] = Math.floor(this.fftBuf[i] * 0.82);
        }
      }
    }

    const compReductionDb =
      this.isPlayingState && this.chain ? Math.abs(this.chain.compressor.reduction) : 0;

    return {
      peakL,
      peakR,
      rmsL,
      rmsR,
      clipped: this.clipLatch,
      compReductionDb,
      fftBins: this.fftBuf,
      recWaveSample: this.recLatestSample,
    };
  }

  async decodeImportedFile(file: File): Promise<{
    sampleRate: number;
    channels: Float32Array[];
    durationSec: number;
  }> {
    const ctx = await this.ensureContext();
    const arrayBuf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    const chs: Float32Array[] = [];
    for (let c = 0; c < Math.min(2, decoded.numberOfChannels); c++) {
      chs.push(new Float32Array(decoded.getChannelData(c)));
    }
    if (chs.length === 1) {
      chs.push(new Float32Array(chs[0]));
    }
    return {
      sampleRate: decoded.sampleRate,
      channels: chs,
      durationSec: decoded.duration,
    };
  }
}

export const audioEngine = new VoiceMachineAudioEngine();
