import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DspParams,
  EQ_PRESETS,
  EncoderDef,
  EqBandKey,
  ExportFormat,
  ExportOptions,
  ExportResult,
  HardwareMode,
  MemoRecord,
  SpaceModel,
} from '../types/audio';
import { computeEqResponseCurve } from '../audio/dspGraph';
import { MeterTelemetry } from '../audio/engine';
import { computeWaveformPeaks } from '../audio/waveformOps';
import { mechSfx } from '../audio/mechSfx';
import { DotMatrixTimecode } from './DotMatrixTimecode';

export type TapeBank = 'TRIM' | 'FADE';
export type EqBandSelection = 'ALL' | EqBandKey;
export type DynBank = 'COMP' | 'GATE';
export type FxBank = 'TAPE' | 'SPACE';

interface OledDisplayProps {
  mode: HardwareMode;
  memo: MemoRecord;
  memos: MemoRecord[];
  encoders: EncoderDef[];
  telemetry: MeterTelemetry;
  playheadSec: number;
  isPlaying: boolean;
  isRecording: boolean;
  recordingSec: number;
  bypassed: boolean;
  canUndo: boolean;
  tapeBank: TapeBank;
  eqBand: EqBandSelection;
  eqSolo: boolean;
  dynBank: DynBank;
  fxBank: FxBank;
  exportOptions: ExportOptions;
  exportBusy: boolean;
  exportProgress: { pct: number; stage: string };
  lastExport: ExportResult | null;
  exportError: string | null;
  micDevices: MediaDeviceInfo[];
  selectedMicId: string;
  recHpf80Hz: boolean;
  onClearClip: () => void;
  onSeek: (sec: number) => void;
  onUpdateMemoTrim: (patch: Partial<Pick<MemoRecord, 'inSec' | 'outSec' | 'fadeInSec' | 'fadeOutSec'>>) => void;
  onUpdateDsp: (patch: Partial<DspParams>) => void;
  onCrop: () => void;
  onNormalize: () => void;
  onStripSilence: () => void;
  onAddCue: () => void;
  onUndo: () => void;
  onSetTapeBank: (b: TapeBank) => void;
  onSelectEqBand: (b: EqBandSelection) => void;
  onToggleEqSolo: () => void;
  onSetDynBank: (b: DynBank) => void;
  onSetFxBank: (b: FxBank) => void;
  onChangeExportOptions: (patch: Partial<ExportOptions>) => void;
  onRunExport: () => void;
  onShareLastExport: () => void;
  onSelectMemo: (id: string) => void;
  onRenameMemo: (id: string, title: string) => void;
  onToggleFavorite: (id: string) => void;
  onDuplicateMemo: (id: string) => void;
  onDeleteMemo: (id: string) => void;
  onSelectMic: (deviceId: string) => void;
  onToggleRecHpf: () => void;
}

function estimateExportBytes(memo: MemoRecord, opts: ExportOptions): number {
  const dur = opts.useTrimAndFades
    ? Math.max(0.1, memo.outSec - memo.inSec)
    : Math.max(0.1, memo.durationSec);
  const effDur = opts.bakeDsp ? dur / Math.max(0.5, memo.dsp.speed) : dur;
  const ch = opts.mono || (opts.bakeDsp && memo.dsp.monoSum) ? 1 : 2;
  if (opts.format === 'wav' || opts.format === 'aiff') {
    return Math.round(effDur * opts.sampleRate * ch * (opts.bitDepth / 8));
  }
  if (opts.format === 'flac') {
    return Math.round(effDur * opts.sampleRate * ch * (opts.bitDepth / 8) * 0.56);
  }
  return Math.round((opts.bitrateKbps * 1000 * effDur) / 8);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const OledDisplay: React.FC<OledDisplayProps> = ({
  mode,
  memo,
  memos,
  encoders,
  telemetry,
  playheadSec,
  isPlaying,
  isRecording,
  recordingSec,
  bypassed,
  canUndo,
  tapeBank,
  eqBand,
  eqSolo,
  dynBank,
  fxBank,
  exportOptions,
  exportBusy,
  exportProgress,
  lastExport,
  exportError,
  micDevices,
  selectedMicId,
  recHpf80Hz,
  onClearClip,
  onSeek,
  onUpdateMemoTrim,
  onUpdateDsp,
  onCrop,
  onNormalize,
  onStripSilence,
  onAddCue,
  onUndo,
  onSetTapeBank,
  onSelectEqBand,
  onToggleEqSolo,
  onSetDynBank,
  onSetFxBank,
  onChangeExportOptions,
  onRunExport,
  onShareLastExport,
  onSelectMemo,
  onRenameMemo,
  onToggleFavorite,
  onDuplicateMemo,
  onDeleteMemo,
  onSelectMic,
  onToggleRecHpf,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState<1 | 2 | 4>(1);
  const [dragTarget, setDragTarget] = useState<
    | null
    | { kind: 'playhead' }
    | { kind: 'in' }
    | { kind: 'out' }
    | { kind: 'eq'; band: 'hpf' | 'low' | 'lmid' | 'hmid' | 'high' | 'lpf' }
  >(null);

  const recHistoryRef = useRef<number[]>(new Array(96).fill(0));
  useEffect(() => {
    if (isRecording) {
      recHistoryRef.current.push(telemetry.recWaveSample);
      if (recHistoryRef.current.length > 96) recHistoryRef.current.shift();
    }
  }, [isRecording, telemetry.recWaveSample, recordingSec]);

  const peaks = useMemo(() => {
    return computeWaveformPeaks(memo.channels, 240);
  }, [memo.channels]);

  const viewWindow = useMemo(() => {
    const dur = Math.max(0.1, memo.durationSec);
    if (zoom === 1) return { start: 0, end: dur };
    const span = dur / zoom;
    const half = span / 2;
    let start = Math.max(0, playheadSec - half);
    let end = start + span;
    if (end > dur) {
      end = dur;
      start = Math.max(0, dur - span);
    }
    return { start, end };
  }, [memo.durationSec, playheadSec, zoom]);

  // Draw crisp retina vector OLED canvas for TAPE / EQ / DYN / FX
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode === 'CONV' || mode === 'MEMO') return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    const cw = rect.width;
    const ch = rect.height;

    ctx.fillStyle = '#08090C';
    ctx.fillRect(0, 0, cw, ch);

    // 1px Swiss technical grid
    ctx.strokeStyle = '#151922';
    ctx.lineWidth = 1;
    const cols = 8;
    const rows = 4;
    for (let i = 1; i < cols; i++) {
      const x = Math.round((cw / cols) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ch);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const y = Math.round((ch / rows) * j) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }

    if (mode === 'TAPE') {
      const midY = ch * 0.52;
      if (isRecording) {
        // Live scrolling red-orange record trace
        const hist = recHistoryRef.current;
        const barW = cw / hist.length;
        for (let i = 0; i < hist.length; i++) {
          const amp = Math.max(0.03, Math.min(1, hist[i] * 1.35)) * (ch * 0.38);
          ctx.fillStyle = i === hist.length - 1 ? '#ffffff' : '#ff3b2f';
          ctx.fillRect(i * barW, midY - amp, Math.max(1.5, barW - 1), amp * 2);
        }
        ctx.fillStyle = '#ff3b2f';
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillText('● RECORDING 32-BIT FLOAT PCM', 10, 16);
      } else {
        const dur = Math.max(0.1, memo.durationSec);
        const toX = (sec: number) =>
          ((sec - viewWindow.start) / Math.max(0.01, viewWindow.end - viewWindow.start)) * cw;

        const inX = toX(memo.inSec);
        const outX = toX(memo.outSec);

        // Dim trimmed outer regions
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        if (inX > 0) ctx.fillRect(0, 0, Math.min(cw, inX), ch);
        if (outX < cw) ctx.fillRect(Math.max(0, outX), 0, cw - Math.max(0, outX), ch);

        // Draw waveform bars
        const numBins = peaks.length;
        const startBin = Math.floor((viewWindow.start / dur) * numBins);
        const endBin = Math.ceil((viewWindow.end / dur) * numBins);
        const visibleCount = Math.max(1, endBin - startBin);
        const barStep = cw / visibleCount;

        for (let b = startBin; b < endBin; b++) {
          const idx = Math.max(0, Math.min(numBins - 1, b));
          const x = (b - startBin) * barStep;
          const timeAtBin = (b / numBins) * dur;
          const insideTrim = timeAtBin >= memo.inSec && timeAtBin <= memo.outSec;
          const amp = Math.max(0.025, peaks[idx]) * (ch * 0.37);

          ctx.fillStyle =
            timeAtBin <= playheadSec
              ? insideTrim
                ? '#ff5a1f'
                : '#5a3224'
              : insideTrim
                ? '#d7dce7'
                : '#444a58';

          ctx.fillRect(x, midY - amp, Math.max(1.2, barStep - 0.8), amp * 2);
        }

        // Visual Fade In / Fade Out envelopes
        if (memo.fadeInSec > 0.01) {
          const fiEndX = toX(memo.inSec + memo.fadeInSec);
          ctx.strokeStyle = '#f5a623';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(inX, ch * 0.88);
          ctx.quadraticCurveTo((inX + fiEndX) / 2, ch * 0.25, fiEndX, ch * 0.14);
          ctx.stroke();
        }
        if (memo.fadeOutSec > 0.01) {
          const foStartX = toX(memo.outSec - memo.fadeOutSec);
          ctx.strokeStyle = '#f5a623';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(foStartX, ch * 0.14);
          ctx.quadraticCurveTo((foStartX + outX) / 2, ch * 0.25, outX, ch * 0.88);
          ctx.stroke();
        }

        // Cue markers
        for (const cue of memo.cues) {
          const cx = toX(cue.timeSec);
          if (cx < -10 || cx > cw + 10) continue;
          ctx.strokeStyle = cue.color;
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(cx, 12);
          ctx.lineTo(cx, ch);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = cue.color;
          ctx.fillRect(cx - 8, 2, 16, 10);
          ctx.fillStyle = '#08090C';
          ctx.font = '700 8px ui-monospace, monospace';
          ctx.fillText(cue.label, cx - 5, 10);
        }

        // IN / OUT trim flags
        const drawFlag = (x: number, label: string, color: string, alignRight = false) => {
          if (x < -8 || x > cw + 8) return;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, ch);
          ctx.stroke();
          ctx.fillStyle = color;
          const bx = alignRight ? x - 18 : x;
          ctx.fillRect(bx, ch - 13, 18, 12);
          ctx.fillStyle = '#08090C';
          ctx.font = '800 8px ui-monospace, monospace';
          ctx.fillText(label, bx + 2, ch - 4);
        };

        drawFlag(inX, 'IN', '#2d7ff9', false);
        drawFlag(outX, 'OUT', '#ff4800', true);

        // Playhead cursor
        const px = toX(playheadSec);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, ch);
        ctx.stroke();
      }
    } else if (mode === 'EQ') {
      const minLog = Math.log10(20);
      const maxLog = Math.log10(20000);
      const freqToX = (f: number) =>
        ((Math.log10(Math.max(20, Math.min(20000, f))) - minLog) / (maxLog - minLog)) * cw;
      const dbToY = (db: number) => ch * 0.5 - (db / 18) * (ch * 0.42);

      // 0 dB centerline
      ctx.strokeStyle = '#252a36';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, ch * 0.5);
      ctx.lineTo(cw, ch * 0.5);
      ctx.stroke();

      // Live 64-band logarithmic FFT spectrum
      const fft = telemetry.fftBins;
      const sr = memo.sampleRate || 48000;
      const bars = 56;
      for (let i = 0; i < bars; i++) {
        const f = Math.pow(10, minLog + (i / (bars - 1)) * (maxLog - minLog));
        const bin = Math.min(fft.length - 1, Math.max(1, Math.round((f / (sr / 2)) * fft.length)));
        const mag = fft[bin] / 255;
        const x = (i / bars) * cw;
        const barH = mag * ch * 0.78;
        ctx.fillStyle = bypassed ? 'rgba(130,138,155,0.22)' : 'rgba(45, 127, 249, 0.24)';
        ctx.fillRect(x, ch - barH, Math.max(1.5, cw / bars - 1.5), barH);
      }

      // Composite EQ Response Curve
      const evalFreqs: number[] = [];
      const steps = 96;
      for (let i = 0; i < steps; i++) {
        evalFreqs.push(Math.pow(10, minLog + (i / (steps - 1)) * (maxLog - minLog)));
      }
      const curveDb = computeEqResponseCurve(memo.dsp, evalFreqs, sr);

      ctx.strokeStyle = bypassed ? '#626878' : '#ff6b2b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < steps; i++) {
        const x = (i / (steps - 1)) * cw;
        const y = Math.max(4, Math.min(ch - 4, dbToY(curveDb[i])));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Interactive band handles
      const nodes: Array<{ band: EqBandKey; x: number; y: number; color: string; tag: string }> = [
        { band: 'hpf', x: freqToX(memo.dsp.hpfHz), y: dbToY(0), color: '#6c9ae0', tag: 'HP' },
        { band: 'low', x: freqToX(memo.dsp.eqLow.freq), y: dbToY(memo.dsp.eqLow.gain), color: '#6c9ae0', tag: 'L' },
        { band: 'lmid', x: freqToX(memo.dsp.eqLowMid.freq), y: dbToY(memo.dsp.eqLowMid.gain), color: '#d4af73', tag: 'LM' },
        { band: 'hmid', x: freqToX(memo.dsp.eqHighMid.freq), y: dbToY(memo.dsp.eqHighMid.gain), color: '#d2d4d2', tag: 'HM' },
        { band: 'high', x: freqToX(memo.dsp.eqHigh.freq), y: dbToY(memo.dsp.eqHigh.gain), color: '#ee643c', tag: 'H' },
        { band: 'lpf', x: freqToX(memo.dsp.lpfHz), y: dbToY(0), color: '#ee643c', tag: 'LP' },
      ];

      // If SOLO bandpass audition is active, highlight the swept band region
      if (eqSolo) {
        const soloFreq =
          eqBand === 'hpf'
            ? memo.dsp.hpfHz
            : eqBand === 'low'
              ? memo.dsp.eqLow.freq
              : eqBand === 'hmid'
                ? memo.dsp.eqHighMid.freq
                : eqBand === 'high'
                  ? memo.dsp.eqHigh.freq
                  : eqBand === 'lpf'
                    ? memo.dsp.lpfHz
                    : eqBand === 'deess'
                      ? memo.dsp.deEsserFreqHz
                      : memo.dsp.eqLowMid.freq;
        const sx = freqToX(soloFreq);
        ctx.fillStyle = 'rgba(228, 80, 38, 0.16)';
        ctx.fillRect(sx - 14, 0, 28, ch);
        ctx.strokeStyle = '#e45026';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, ch);
        ctx.stroke();
      }

      for (const nd of nodes) {
        const isSel = eqBand === nd.band;
        if (isSel) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(nd.x, nd.y, 7.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = nd.color;
        ctx.beginPath();
        ctx.arc(nd.x, nd.y, isSel ? 4.8 : 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#050608';
        ctx.beginPath();
        ctx.arc(nd.x, nd.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Frequency axis markers
      ctx.fillStyle = '#5f6675';
      ctx.font = '700 8px ui-monospace, monospace';
      for (const labelF of [50, 200, 1000, 5000, 16000]) {
        const lx = freqToX(labelF);
        ctx.fillText(labelF >= 1000 ? `${labelF / 1000}k` : `${labelF}`, lx - 7, ch - 4);
      }
    } else if (mode === 'DYN') {
      // Split screen: Left = Compressor Transfer Knee Graph, Right = GR Meter & Gate
      const graphSize = Math.min(ch - 16, cw * 0.48);
      const gx = 12;
      const gy = (ch - graphSize) / 2;

      ctx.strokeStyle = '#262b36';
      ctx.strokeRect(gx, gy, graphSize, graphSize);

      // 1:1 reference line
      ctx.strokeStyle = '#2e3442';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(gx, gy + graphSize);
      ctx.lineTo(gx + graphSize, gy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Transfer curve (-60..0 dB)
      const th = memo.dsp.compThresholdDb;
      const ratio = Math.max(1, memo.dsp.compRatio);
      const mapDb = (db: number) => Math.max(0, Math.min(1, (db + 60) / 60));

      ctx.strokeStyle = bypassed ? '#626878' : '#2d7ff9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let db = -60; db <= 0; db += 2) {
        const outDb = db <= th ? db : th + (db - th) / ratio;
        const x = gx + mapDb(db) * graphSize;
        const y = gy + graphSize - mapDb(outDb) * graphSize;
        if (db === -60) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Live input signal dot on transfer curve
      const liveLin = Math.max(telemetry.rmsL, telemetry.rmsR);
      const liveDb = Math.max(-60, Math.min(0, 20 * Math.log10(Math.max(1e-4, liveLin))));
      const liveOutDb = liveDb <= th ? liveDb : th + (liveDb - th) / ratio;
      const dotX = gx + mapDb(liveDb) * graphSize;
      const dotY = gy + graphSize - mapDb(liveOutDb) * graphSize;
      ctx.fillStyle = '#ff4800';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
      ctx.fill();

      // Right side telemetry: GR Meter + Gate + De-Esser readout
      const rx = gx + graphSize + 18;
      const rw = cw - rx - 12;

      ctx.fillStyle = '#8b93a5';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillText(`GAIN REDUCTION  -${telemetry.compReductionDb.toFixed(1)} dB`, rx, gy + 12);

      // GR bar
      ctx.fillStyle = '#141821';
      ctx.fillRect(rx, gy + 18, rw, 12);
      const grNorm = Math.min(1, telemetry.compReductionDb / 24);
      ctx.fillStyle = '#ff4800';
      ctx.fillRect(rx + rw * (1 - grNorm), gy + 18, rw * grNorm, 12);

      // Gate status
      const gateActive = memo.dsp.noiseGateDb > -79.5;
      const gateOpen = !gateActive || liveDb >= memo.dsp.noiseGateDb;
      ctx.fillStyle = '#8b93a5';
      ctx.fillText(
        `NOISE GATE  ${gateActive ? `${memo.dsp.noiseGateDb} dB` : 'OFF'}`,
        rx,
        gy + 50
      );
      ctx.fillStyle = gateOpen ? '#30d158' : '#f5a623';
      ctx.fillRect(rx, gy + 56, 10, 10);
      ctx.fillStyle = '#d8dde8';
      ctx.fillText(gateOpen ? 'OPEN' : 'ATTENUATED', rx + 16, gy + 64);

      ctx.fillStyle = '#8b93a5';
      ctx.fillText(
        `DE-ESSER  ${memo.dsp.deEsserDb.toFixed(1)} dB @ ${(memo.dsp.deEsserFreqHz / 1000).toFixed(1)}k`,
        rx,
        gy + 84
      );
      ctx.fillText(`TAPE SAT  ${memo.dsp.tapeDrive}%`, rx, gy + 100);
    } else if (mode === 'FX') {
      // OP-1 Field style vector tape tension + room wireframe
      const cx1 = cw * 0.28;
      const cy1 = ch * 0.5;
      const rad = Math.min(cw * 0.2, ch * 0.36);

      // Tape speed / pitch gauge circle
      ctx.strokeStyle = '#252b38';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx1, cy1, rad, 0, Math.PI * 2);
      ctx.stroke();

      // Speed arc
      const spdNorm = (memo.dsp.speed - 0.5) / 1.5;
      ctx.strokeStyle = '#2d7ff9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx1, cy1, rad - 5, -Math.PI * 0.75, -Math.PI * 0.75 + spdNorm * Math.PI * 1.5);
      ctx.stroke();

      ctx.fillStyle = '#eef1f7';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${memo.dsp.speed.toFixed(2)}x`, cx1, cy1 - 2);
      ctx.fillStyle = '#f5a623';
      ctx.font = '700 9px ui-monospace, monospace';
      const pitchTxt = memo.dsp.tapeLink
        ? 'VARISPEED'
        : `${memo.dsp.pitchSemitones >= 0 ? '+' : ''}${memo.dsp.pitchSemitones.toFixed(1)} ST`;
      ctx.fillText(pitchTxt, cx1, cy1 + 13);
      ctx.textAlign = 'left';

      // Right side: 3D Acoustic Space Wireframe scaled by reverbMix
      const rx = cw * 0.58;
      const rw = cw * 0.34;
      const ry = ch * 0.16;
      const rh = ch * 0.68;
      const depth = 8 + (memo.dsp.reverbMix / 100) * 26;

      ctx.strokeStyle = memo.dsp.reverbMix > 2 ? '#ff4800' : '#323846';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(rx, ry, rw - depth, rh - depth);
      ctx.strokeStyle = memo.dsp.reverbMix > 2 ? 'rgba(255,72,0,0.5)' : '#222631';
      ctx.strokeRect(rx + depth, ry + depth, rw - depth, rh - depth);
      // Corner perspective lines
      const corners: Array<[number, number]> = [
        [rx, ry],
        [rx + rw - depth, ry],
        [rx, ry + rh - depth],
        [rx + rw - depth, ry + rh - depth],
      ];
      for (const [cxp, cyp] of corners) {
        ctx.beginPath();
        ctx.moveTo(cxp, cyp);
        ctx.lineTo(cxp + depth, cyp + depth);
        ctx.stroke();
      }
      ctx.fillStyle = '#d7dce7';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillText(
        `${memo.dsp.reverbModel.toUpperCase()}  ${memo.dsp.reverbMix}%`,
        rx,
        ch - 8
      );
    }

    ctx.restore();
  }, [
    mode,
    memo,
    peaks,
    telemetry,
    playheadSec,
    isPlaying,
    isRecording,
    recordingSec,
    bypassed,
    viewWindow,
    eqBand,
    eqSolo,
  ]);

  // Pointer interactions on the OLED canvas (scrubbing, IN/OUT flags, EQ drag)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isRecording) return;
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (mode === 'TAPE') {
      const toX = (sec: number) =>
        ((sec - viewWindow.start) / Math.max(0.01, viewWindow.end - viewWindow.start)) *
        rect.width;
      const inX = toX(memo.inSec);
      const outX = toX(memo.outSec);

      if (Math.abs(x - inX) < 14 && y > rect.height * 0.55) {
        setDragTarget({ kind: 'in' });
        return;
      }
      if (Math.abs(x - outX) < 14 && y > rect.height * 0.55) {
        setDragTarget({ kind: 'out' });
        return;
      }

      // Click cue marker check
      for (const cue of memo.cues) {
        if (Math.abs(x - toX(cue.timeSec)) < 11 && y < 22) {
          onSeek(cue.timeSec);
          return;
        }
      }

      setDragTarget({ kind: 'playhead' });
      const ratio = Math.max(0, Math.min(1, x / rect.width));
      onSeek(viewWindow.start + ratio * (viewWindow.end - viewWindow.start));
    } else if (mode === 'EQ') {
      const minLog = Math.log10(20);
      const maxLog = Math.log10(20000);
      const freqToX = (f: number) =>
        ((Math.log10(Math.max(20, Math.min(20000, f))) - minLog) / (maxLog - minLog)) *
        rect.width;
      const dbToY = (db: number) => rect.height * 0.5 - (db / 18) * (rect.height * 0.42);

      const candidates: Array<{
        band: 'hpf' | 'low' | 'lmid' | 'hmid' | 'high' | 'lpf';
        px: number;
        py: number;
      }> = [
        { band: 'hpf', px: freqToX(memo.dsp.hpfHz), py: dbToY(0) },
        { band: 'low', px: freqToX(memo.dsp.eqLow.freq), py: dbToY(memo.dsp.eqLow.gain) },
        { band: 'lmid', px: freqToX(memo.dsp.eqLowMid.freq), py: dbToY(memo.dsp.eqLowMid.gain) },
        { band: 'hmid', px: freqToX(memo.dsp.eqHighMid.freq), py: dbToY(memo.dsp.eqHighMid.gain) },
        { band: 'high', px: freqToX(memo.dsp.eqHigh.freq), py: dbToY(memo.dsp.eqHigh.gain) },
        { band: 'lpf', px: freqToX(memo.dsp.lpfHz), py: dbToY(0) },
      ];

      let best: typeof candidates[number] | null = null;
      let bestDist = 26;
      for (const c of candidates) {
        const d = Math.hypot(x - c.px, y - c.py);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      if (best) {
        onSelectEqBand(best.band);
        setDragTarget({ kind: 'eq', band: best.band });
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

    if (dragTarget.kind === 'playhead') {
      const ratio = x / rect.width;
      onSeek(viewWindow.start + ratio * (viewWindow.end - viewWindow.start));
    } else if (dragTarget.kind === 'in') {
      const sec = viewWindow.start + (x / rect.width) * (viewWindow.end - viewWindow.start);
      onUpdateMemoTrim({ inSec: Math.max(0, Math.min(memo.outSec - 0.1, sec)) });
    } else if (dragTarget.kind === 'out') {
      const sec = viewWindow.start + (x / rect.width) * (viewWindow.end - viewWindow.start);
      onUpdateMemoTrim({ outSec: Math.min(memo.durationSec, Math.max(memo.inSec + 0.1, sec)) });
    } else if (dragTarget.kind === 'eq') {
      const minLog = Math.log10(20);
      const maxLog = Math.log10(20000);
      const freq = Math.round(Math.pow(10, minLog + (x / rect.width) * (maxLog - minLog)));
      const gain = Number(
        Math.max(-15, Math.min(15, ((rect.height * 0.5 - y) / (rect.height * 0.42)) * 18)).toFixed(1)
      );
      if (dragTarget.band === 'hpf') {
        onUpdateDsp({ hpfHz: Math.max(20, Math.min(1000, freq)) });
      } else if (dragTarget.band === 'lpf') {
        onUpdateDsp({ lpfHz: Math.max(1000, Math.min(20000, freq)) });
      } else if (dragTarget.band === 'low') {
        onUpdateDsp({ eqLow: { ...memo.dsp.eqLow, freq: Math.max(40, Math.min(400, freq)), gain } });
      } else if (dragTarget.band === 'lmid') {
        onUpdateDsp({
          eqLowMid: { ...memo.dsp.eqLowMid, freq: Math.max(150, Math.min(2000, freq)), gain },
        });
      } else if (dragTarget.band === 'hmid') {
        onUpdateDsp({
          eqHighMid: { ...memo.dsp.eqHighMid, freq: Math.max(800, Math.min(8000, freq)), gain },
        });
      } else if (dragTarget.band === 'high') {
        onUpdateDsp({
          eqHigh: { ...memo.dsp.eqHigh, freq: Math.max(3000, Math.min(16000, freq)), gain },
        });
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragTarget(null);
  };

  const estBytes = estimateExportBytes(memo, exportOptions);
  const formats: ExportFormat[] = ['wav', 'flac', 'mp3', 'm4a', 'aiff', 'webm'];
  const sampleRates: Array<ExportOptions['sampleRate']> = [22050, 44100, 48000, 96000];
  const spaceModels: SpaceModel[] = ['booth', 'room', 'plate', 'hall'];
  const eqBandTabs: Array<{ id: EqBandSelection; label: string }> = [
    { id: 'ALL', label: 'ALL' },
    { id: 'hpf', label: 'HPF' },
    { id: 'low', label: 'LOW' },
    { id: 'lmid', label: 'LMID' },
    { id: 'hmid', label: 'HMID' },
    { id: 'high', label: 'HIGH' },
    { id: 'lpf', label: 'LPF' },
    { id: 'deess', label: 'DE-S' },
  ];

  const [presetIdx, setPresetIdx] = useState(0);

  return (
    <section className="vm7-oled-bezel" aria-label="OLED Vector Display">
      <div className="vm7-oled-screen">
        {/* Top Telemetry HUD (TP-7 Monochrome Instrument Layout) */}
        <div className="vm7-oled-hud">
          <div className="vm7-hud-left">
            <span className={`vm7-mode-tag ${isRecording ? 'rec' : ''}`}>
              {isRecording ? 'REC' : mode}
            </span>
            <span className="vm7-reel-pill">{String(memo.reelNumber).padStart(2, '0')}</span>
            <span className="vm7-reel-name">{memo.title}</span>
          </div>

          <div className="vm7-hud-right">
            <span className="vm7-sr-badge">{Math.round(memo.sampleRate / 1000)}/32</span>
            <DotMatrixTimecode seconds={isRecording ? recordingSec : playheadSec} />
            <span
              className={`vm7-clip-pill ${telemetry.clipped ? 'clipped' : ''}`}
              onClick={onClearClip}
              title="Click to reset clip latch"
            >
              CLP
            </span>
          </div>
        </div>

        {/* Mode Body */}
        <div className="vm7-oled-body">
          {mode === 'CONV' ? (
            <div className="vm7-oled-panel">
              <div className="vm7-matrix-row">
                <span className="vm7-matrix-label">FORMAT</span>
                <div className="vm7-chip-group">
                  {formats.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      className={`vm7-oled-btn orange ${exportOptions.format === fmt ? 'active' : ''}`}
                      onClick={() => {
                        mechSfx.playKeyDown('normal');
                        onChangeExportOptions({ format: fmt });
                      }}
                    >
                      {fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="vm7-matrix-row">
                <span className="vm7-matrix-label">RATE</span>
                <div className="vm7-chip-group">
                  {sampleRates.map((sr) => {
                    const disabled =
                      (exportOptions.format === 'mp3' || exportOptions.format === 'm4a') &&
                      sr === 96000;
                    return (
                      <button
                        key={sr}
                        type="button"
                        disabled={disabled}
                        className={`vm7-oled-btn ${exportOptions.sampleRate === sr ? 'active' : ''}`}
                        style={{ opacity: disabled ? 0.35 : 1 }}
                        onClick={() => {
                          mechSfx.playKeyDown('normal');
                          onChangeExportOptions({ sampleRate: sr });
                        }}
                      >
                        {(sr / 1000).toFixed(sr === 22050 || sr === 44100 ? 1 : 0)}k
                      </button>
                    );
                  })}
                </div>
              </div>

              {exportOptions.format === 'wav' ||
              exportOptions.format === 'flac' ||
              exportOptions.format === 'aiff' ? (
                <div className="vm7-matrix-row">
                  <span className="vm7-matrix-label">DEPTH</span>
                  <div className="vm7-chip-group">
                    {([16, 24, 32] as const).map((bd) => {
                      const disabled = bd === 32 && exportOptions.format !== 'wav';
                      return (
                        <button
                          key={bd}
                          type="button"
                          disabled={disabled}
                          className={`vm7-oled-btn ochre ${exportOptions.bitDepth === bd ? 'active' : ''}`}
                          style={{ opacity: disabled ? 0.35 : 1 }}
                          onClick={() => {
                            mechSfx.playKeyDown('normal');
                            onChangeExportOptions({ bitDepth: bd });
                          }}
                        >
                          {bd === 32 ? '32f' : `${bd}B`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="vm7-matrix-row">
                  <span className="vm7-matrix-label">BITRATE</span>
                  <div className="vm7-chip-group">
                    {([128, 192, 256, 320] as const).map((br) => (
                      <button
                        key={br}
                        type="button"
                        className={`vm7-oled-btn ochre ${exportOptions.bitrateKbps === br ? 'active' : ''}`}
                        onClick={() => {
                          mechSfx.playKeyDown('normal');
                          onChangeExportOptions({ bitrateKbps: br });
                        }}
                      >
                        {br}K
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="vm7-matrix-row">
                <span className="vm7-matrix-label">MASTER</span>
                <div className="vm7-chip-group">
                  <button
                    type="button"
                    className={`vm7-oled-btn ${exportOptions.bakeDsp ? 'active' : ''}`}
                    onClick={() => {
                      mechSfx.playKeyDown('normal');
                      onChangeExportOptions({ bakeDsp: !exportOptions.bakeDsp });
                    }}
                  >
                    {exportOptions.bakeDsp ? 'DSP ON' : 'RAW'}
                  </button>
                  <button
                    type="button"
                    className={`vm7-oled-btn ${exportOptions.mono ? 'active' : ''}`}
                    onClick={() => {
                      mechSfx.playKeyDown('normal');
                      onChangeExportOptions({ mono: !exportOptions.mono });
                    }}
                  >
                    {exportOptions.mono ? 'MONO' : 'STEREO'}
                  </button>
                  <button
                    type="button"
                    className={`vm7-oled-btn ${exportOptions.useTrimAndFades ? 'active' : ''}`}
                    onClick={() => {
                      mechSfx.playKeyDown('normal');
                      onChangeExportOptions({ useTrimAndFades: !exportOptions.useTrimAndFades });
                    }}
                  >
                    {exportOptions.useTrimAndFades ? 'IN-OUT' : 'FULL'}
                  </button>
                </div>
              </div>

              {exportError && (
                <div style={{ fontSize: '8.5px', color: '#ff5247' }}>ERR: {exportError}</div>
              )}

              <div className="vm7-export-footer">
                <span style={{ fontSize: '8px', color: '#9ba3b4', minWidth: '58px' }}>
                  {exportBusy ? `${exportProgress.pct}%` : `~${formatBytes(estBytes)}`}
                </span>
                <button
                  type="button"
                  className="vm7-export-cta"
                  disabled={exportBusy}
                  onClick={() => {
                    mechSfx.playKeyDown('orange');
                    onRunExport();
                  }}
                >
                  {exportBusy
                    ? exportProgress.stage
                    : `EXPORT .${exportOptions.format.toUpperCase()}`}
                </button>
                {lastExport && (
                  <button
                    type="button"
                    className="vm7-oled-btn active"
                    onClick={onShareLastExport}
                    title="iOS Share Sheet / AirDrop / Save to Files"
                  >
                    SHARE
                  </button>
                )}
              </div>
            </div>
          ) : mode === 'MEMO' ? (
            <div className="vm7-oled-panel">
              <div className="vm7-matrix-row">
                <span className="vm7-matrix-label">MIC IN</span>
                <div className="vm7-chip-group" style={{ maxWidth: '75%' }}>
                  {micDevices.length > 0 && (
                    <select
                      value={selectedMicId}
                      onChange={(e) => onSelectMic(e.target.value)}
                      style={{
                        background: '#11141a',
                        color: '#e5e8f0',
                        border: '1px solid #252a36',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '8px',
                        maxWidth: '130px',
                        padding: '2px',
                      }}
                    >
                      <option value="">DEFAULT MIC</option>
                      {micDevices.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `MIC ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className={`vm7-oled-btn ${recHpf80Hz ? 'active' : ''}`}
                    onClick={() => {
                      mechSfx.playKeyDown('normal');
                      onToggleRecHpf();
                    }}
                  >
                    80Hz CUT
                  </button>
                </div>
              </div>

              {memos.map((m) => (
                <div
                  key={m.id}
                  className={`vm7-memo-row ${m.id === memo.id ? 'selected' : ''}`}
                  onClick={() => onSelectMemo(m.id)}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <input
                      className="vm7-memo-title-input"
                      value={m.title}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onRenameMemo(m.id, e.target.value)}
                      aria-label={`Reel ${m.reelNumber} title`}
                    />
                    <div style={{ fontSize: '7.5px', color: '#788091' }}>
                      #{String(m.reelNumber).padStart(3, '0')} · {m.durationSec.toFixed(2)}s ·{' '}
                      {(m.sampleRate / 1000).toFixed(1)}kHz
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '3px', flexShrink: 0 }}>
                    <button
                      type="button"
                      className={`vm7-oled-btn ochre ${m.favorite ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(m.id);
                      }}
                    >
                      ★
                    </button>
                    <button
                      type="button"
                      className="vm7-oled-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateMemo(m.id);
                      }}
                      title="Duplicate reel"
                    >
                      DUP
                    </button>
                    {memos.length > 1 && (
                      <button
                        type="button"
                        className="vm7-oled-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteMemo(m.id);
                        }}
                        title="Delete reel"
                      >
                        DEL
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <canvas
                ref={canvasRef}
                className="vm7-oled-canvas"
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
              />

              {/* Mode-Specific OLED Soft-Key Toolbar */}
              <div className="vm7-oled-toolbar">
                {mode === 'TAPE' && (
                  <>
                    <button
                      type="button"
                      className={`vm7-oled-btn ${tapeBank === 'TRIM' ? 'active' : ''}`}
                      onClick={() => onSetTapeBank(tapeBank === 'TRIM' ? 'FADE' : 'TRIM')}
                    >
                      {tapeBank}
                    </button>
                    <button type="button" className="vm7-oled-btn" onClick={onCrop}>
                      CROP
                    </button>
                    <button type="button" className="vm7-oled-btn" onClick={onNormalize}>
                      NORM
                    </button>
                    <button type="button" className="vm7-oled-btn" onClick={onStripSilence}>
                      DE-SIL
                    </button>
                    <button type="button" className="vm7-oled-btn orange" onClick={onAddCue}>
                      +CUE
                    </button>
                    <button
                      type="button"
                      className="vm7-oled-btn"
                      disabled={!canUndo}
                      style={{ opacity: canUndo ? 1 : 0.35 }}
                      onClick={onUndo}
                    >
                      UNDO
                    </button>
                    <button
                      type="button"
                      className={`vm7-oled-btn ${zoom > 1 ? 'active' : ''}`}
                      onClick={() => setZoom(zoom === 1 ? 2 : zoom === 2 ? 4 : 1)}
                    >
                      {zoom}X
                    </button>
                  </>
                )}

                {mode === 'EQ' && (
                  <>
                    <button
                      type="button"
                      className={`vm7-oled-btn orange ${eqSolo ? 'active' : ''}`}
                      onClick={() => {
                        mechSfx.playKeyDown('normal');
                        onToggleEqSolo();
                      }}
                      title="Bandpass Solo Frequency Audition"
                    >
                      SOLO
                    </button>
                    {eqBandTabs.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className={`vm7-oled-btn ${eqBand === b.id ? 'active' : ''}`}
                        onClick={() => {
                          mechSfx.playKeyDown('normal');
                          onSelectEqBand(b.id);
                        }}
                      >
                        {b.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="vm7-oled-btn ochre active"
                      onClick={() => {
                        const nextIdx = (presetIdx + 1) % EQ_PRESETS.length;
                        setPresetIdx(nextIdx);
                        mechSfx.playKeyDown('normal');
                        onUpdateDsp(EQ_PRESETS[nextIdx].patch);
                      }}
                      title="Cycle Voice EQ Presets"
                    >
                      {EQ_PRESETS[presetIdx].name}
                    </button>
                  </>
                )}

                {mode === 'DYN' && (
                  <>
                    <button
                      type="button"
                      className={`vm7-oled-btn ${dynBank === 'COMP' ? 'active' : ''}`}
                      onClick={() => onSetDynBank('COMP')}
                    >
                      COMPRESSOR
                    </button>
                    <button
                      type="button"
                      className={`vm7-oled-btn ochre ${dynBank === 'GATE' ? 'active' : ''}`}
                      onClick={() => onSetDynBank('GATE')}
                    >
                      GATE + DE-ESS + SAT
                    </button>
                  </>
                )}

                {mode === 'FX' && (
                  <>
                    <button
                      type="button"
                      className={`vm7-oled-btn ${fxBank === 'TAPE' ? 'active' : ''}`}
                      onClick={() => onSetFxBank('TAPE')}
                    >
                      TAPE
                    </button>
                    <button
                      type="button"
                      className={`vm7-oled-btn orange ${fxBank === 'SPACE' ? 'active' : ''}`}
                      onClick={() => onSetFxBank('SPACE')}
                    >
                      SPACE
                    </button>
                    <button
                      type="button"
                      className={`vm7-oled-btn ochre ${memo.dsp.tapeLink ? 'active' : ''}`}
                      onClick={() => onUpdateDsp({ tapeLink: !memo.dsp.tapeLink })}
                    >
                      {memo.dsp.tapeLink ? 'LINK:ON' : 'LINK:OFF'}
                    </button>
                    {spaceModels.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        className={`vm7-oled-btn ${memo.dsp.reverbModel === sp ? 'active' : ''}`}
                        onClick={() => onUpdateDsp({ reverbModel: sp })}
                      >
                        {sp.toUpperCase()}
                      </button>
                    ))}
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Bottom 4-Color Encoder Parameter Readout Bar */}
        <div className="vm7-enc-readout-bar">
          {encoders.map((enc) => (
            <div key={enc.id} className={`vm7-enc-cell ${enc.color}`}>
              <span className="vm7-enc-cell-bar" />
              <span className="vm7-enc-cell-label">{enc.label}</span>
              <span className="vm7-enc-cell-val">{enc.valueText}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
