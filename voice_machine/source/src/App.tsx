import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDemoMemos } from './audio/demoGenerator';
import {
  shareExportedFile,
  transcodeMemo,
  triggerDownload,
} from './audio/encoders/transcoder';
import { audioEngine, MeterTelemetry } from './audio/engine';
import { mechSfx } from './audio/mechSfx';
import {
  cropChannels,
  normalizeChannels,
  shiftCuesAfterCrop,
  stripSilenceChannels,
} from './audio/waveformOps';
import { HardwareChassis } from './components/HardwareChassis';
import { ModeKeyStrip } from './components/ModeKeyStrip';
import {
  DynBank,
  EqBandSelection,
  FxBank,
  OledDisplay,
  TapeBank,
} from './components/OledDisplay';
import { RotaryEncoderRow } from './components/RotaryEncoderRow';
import { TapeDeckSection } from './components/TapeDeckSection';
import {
  deleteMemoFromDb,
  loadAllMemos,
  saveMemoToDb,
} from './storage/memoDb';
import {
  ChassisFinish,
  DEFAULT_DSP_PARAMS,
  DspParams,
  EncoderDef,
  ExportOptions,
  ExportResult,
  HardwareMode,
  MemoRecord,
} from './types/audio';

const INITIAL_TELEMETRY: MeterTelemetry = {
  peakL: 0,
  peakR: 0,
  rmsL: 0,
  rmsR: 0,
  clipped: false,
  compReductionDb: 0,
  fftBins: new Uint8Array(256),
  recWaveSample: 0,
};

const CUE_COLORS = ['#2D7FF9', '#FF4D00', '#F5A623', '#30D158'];

export const App: React.FC = () => {
  const [memos, setMemos] = useState<MemoRecord[]>(() => createDemoMemos());
  const [activeMemoId, setActiveMemoId] = useState<string>('demo-reel-001');
  const [undoStack, setUndoStack] = useState<
    Record<string, Array<{ channels: Float32Array[]; durationSec: number; inSec: number; outSec: number; cues: MemoRecord['cues'] }>>
  >({});

  const [mode, setMode] = useState<HardwareMode>('TAPE');
  const [finish, setFinish] = useState<ChassisFinish>('silver');
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(true);
  const [bypassed, setBypassed] = useState<boolean>(false);
  const [fineMode, setFineMode] = useState<boolean>(false);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(false);

  const [tapeBank, setTapeBank] = useState<TapeBank>('TRIM');
  const [eqBand, setEqBand] = useState<EqBandSelection>('ALL');
  const [eqSolo, setEqSolo] = useState<boolean>(false);
  const [dynBank, setDynBank] = useState<DynBank>('COMP');
  const [fxBank, setFxBank] = useState<FxBank>('TAPE');
  const [monitorVolume, setMonitorVolume] = useState<number>(1.0);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [recordingSec, setRecordingSec] = useState<number>(0);
  const [telemetry, setTelemetry] = useState<MeterTelemetry>(INITIAL_TELEMETRY);

  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [recHpf80Hz, setRecHpf80Hz] = useState<boolean>(true);

  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'wav',
    sampleRate: 48000,
    bitDepth: 24,
    bitrateKbps: 256,
    bakeDsp: true,
    mono: false,
    useTrimAndFades: true,
  });
  const [exportBusy, setExportBusy] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<{ pct: number; stage: string }>({
    pct: 0,
    stage: '',
  });
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [ledFlashText, setLedFlashText] = useState<string | null>(null);
  const ledFlashTimerRef = useRef<number | null>(null);

  const flashLed = useCallback((text: string, durationMs = 1100) => {
    setLedFlashText(text.slice(0, 6).toUpperCase());
    if (ledFlashTimerRef.current !== null) {
      window.clearTimeout(ledFlashTimerRef.current);
    }
    ledFlashTimerRef.current = window.setTimeout(() => {
      setLedFlashText(null);
      ledFlashTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (ledFlashTimerRef.current !== null) {
        window.clearTimeout(ledFlashTimerRef.current);
      }
    };
  }, []);

  const wasPlayingBeforeScrubRef = useRef<boolean>(false);

  // Load saved memos from IndexedDB on mount
  useEffect(() => {
    let alive = true;
    loadAllMemos().then((stored) => {
      if (!alive || stored.length === 0) return;
      setMemos(stored);
      setActiveMemoId(stored[0].id);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Enumerate audio input devices when entering MEMO mode
  useEffect(() => {
    if (mode !== 'MEMO' || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devs) => {
        setMicDevices(devs.filter((d) => d.kind === 'audioinput'));
      })
      .catch(() => {});
  }, [mode]);

  const activeMemo = useMemo(() => {
    return memos.find((m) => m.id === activeMemoId) ?? memos[0];
  }, [memos, activeMemoId]);

  const updateActiveMemo = useCallback(
    (updater: (prev: MemoRecord) => MemoRecord, persist = true) => {
      setMemos((prevList) =>
        prevList.map((item) => {
          if (item.id !== activeMemo.id) return item;
          const next = updater(item);
          if (persist) {
            void saveMemoToDb(next);
          }
          return next;
        })
      );
    },
    [activeMemo.id]
  );

  // Sync DSP, EQ Solo Audition, Monitor Volume & loop bounds to audio engine
  useEffect(() => {
    audioEngine.updateDspParams(activeMemo.dsp, bypassed);
    audioEngine.setLoop(loopEnabled, activeMemo.inSec, activeMemo.outSec);
  }, [activeMemo.dsp, activeMemo.inSec, activeMemo.outSec, bypassed, loopEnabled]);

  useEffect(() => {
    const soloActive = eqSolo && mode === 'EQ' && !bypassed;
    const dsp = activeMemo.dsp;
    let freq = dsp.eqLowMid.freq;
    let q = dsp.eqLowMid.q;
    if (eqBand === 'hpf') {
      freq = dsp.hpfHz;
      q = 1.6;
    } else if (eqBand === 'low') {
      freq = dsp.eqLow.freq;
      q = 1.2;
    } else if (eqBand === 'hmid') {
      freq = dsp.eqHighMid.freq;
      q = dsp.eqHighMid.q;
    } else if (eqBand === 'high') {
      freq = dsp.eqHigh.freq;
      q = 1.2;
    } else if (eqBand === 'lpf') {
      freq = dsp.lpfHz;
      q = 1.6;
    } else if (eqBand === 'deess') {
      freq = dsp.deEsserFreqHz;
      q = 4.5;
    }
    audioEngine.setEqSolo(soloActive, freq, q);
  }, [eqSolo, mode, bypassed, eqBand, activeMemo.dsp]);

  useEffect(() => {
    audioEngine.setMonitorVolume(monitorVolume);
  }, [monitorVolume]);

  // 30fps telemetry & playhead loop
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const playing = audioEngine.isPlaying();
      const recording = audioEngine.isRecording();
      setIsPlaying(playing);
      setIsRecording(recording);
      if (playing) {
        setPlayheadSec(audioEngine.getPlayhead());
      }
      if (recording) {
        setRecordingSec(audioEngine.getRecordingElapsedSec());
      }
      setTelemetry(audioEngine.getTelemetry());
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const pushUndoSnapshot = useCallback((m: MemoRecord) => {
    setUndoStack((prev) => {
      const list = prev[m.id] ?? [];
      const snap = {
        channels: m.channels.map((ch) => ch.slice()),
        durationSec: m.durationSec,
        inSec: m.inSec,
        outSec: m.outSec,
        cues: [...m.cues],
      };
      return {
        ...prev,
        [m.id]: [...list.slice(-9), snap],
      };
    });
  }, []);

  const handleUndo = useCallback(() => {
    const stack = undoStack[activeMemo.id];
    if (!stack || stack.length === 0) return;
    const snap = stack[stack.length - 1];
    setUndoStack((prev) => ({
      ...prev,
      [activeMemo.id]: stack.slice(0, -1),
    }));
    audioEngine.stop();
    updateActiveMemo((m) => ({
      ...m,
      channels: snap.channels,
      durationSec: snap.durationSec,
      inSec: snap.inSec,
      outSec: snap.outSec,
      cues: snap.cues,
    }));
    setPlayheadSec(snap.inSec);
  }, [activeMemo.id, undoStack, updateActiveMemo]);

  const handleUpdateDsp = useCallback(
    (patch: Partial<DspParams>) => {
      updateActiveMemo((m) => ({
        ...m,
        dsp: { ...m.dsp, ...patch },
      }));
    },
    [updateActiveMemo]
  );

  // Build active 4 encoder definitions based on HardwareMode & bank
  const encoders: EncoderDef[] = useMemo(() => {
    const dsp = activeMemo.dsp;

    if (mode === 'TAPE') {
      if (tapeBank === 'FADE') {
        return [
          {
            id: 'fadeIn',
            label: 'FADE IN',
            color: 'blue',
            value: activeMemo.fadeInSec,
            min: 0,
            max: 3.0,
            step: 0.05,
            defaultValue: 0,
            valueText: `${activeMemo.fadeInSec.toFixed(2)}s`,
          },
          {
            id: 'fadeOut',
            label: 'FADE OUT',
            color: 'ochre',
            value: activeMemo.fadeOutSec,
            min: 0,
            max: 3.0,
            step: 0.05,
            defaultValue: 0,
            valueText: `${activeMemo.fadeOutSec.toFixed(2)}s`,
          },
          {
            id: 'inGain',
            label: 'IN GAIN',
            color: 'silver',
            value: dsp.inputGainDb,
            min: -24,
            max: 24,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
          },
          {
            id: 'speed',
            label: 'SPEED',
            color: 'orange',
            value: dsp.speed,
            min: 0.5,
            max: 2.0,
            step: 0.02,
            defaultValue: 1.0,
            valueText: `${dsp.speed.toFixed(2)}x`,
          },
        ];
      }
      return [
        {
          id: 'inSec',
          label: 'IN POINT',
          color: 'blue',
          value: activeMemo.inSec,
          min: 0,
          max: Math.max(0.05, activeMemo.outSec - 0.1),
          step: 0.02,
          defaultValue: 0,
          valueText: `${activeMemo.inSec.toFixed(2)}s`,
        },
        {
          id: 'outSec',
          label: 'OUT POINT',
          color: 'ochre',
          value: activeMemo.outSec,
          min: Math.min(activeMemo.durationSec, activeMemo.inSec + 0.1),
          max: activeMemo.durationSec,
          step: 0.02,
          defaultValue: activeMemo.durationSec,
          valueText: `${activeMemo.outSec.toFixed(2)}s`,
        },
        {
          id: 'inGain',
          label: 'IN GAIN',
          color: 'silver',
          value: dsp.inputGainDb,
          min: -24,
          max: 24,
          step: 0.5,
          defaultValue: 0,
          valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
        },
        {
          id: 'scrub',
          label: 'PLAYHEAD',
          color: 'orange',
          value: playheadSec,
          min: 0,
          max: activeMemo.durationSec,
          step: 0.02,
          defaultValue: activeMemo.inSec,
          valueText: `${playheadSec.toFixed(2)}s`,
        },
      ];
    }

    if (mode === 'EQ') {
      if (eqBand === 'hpf') {
        return [
          {
            id: 'hpfHz',
            label: 'HPF FRQ',
            color: 'blue',
            value: dsp.hpfHz,
            min: 20,
            max: 1000,
            step: 5,
            defaultValue: 60,
            logScale: true,
            valueText: `${Math.round(dsp.hpfHz)}Hz`,
          },
          {
            id: 'inGain',
            label: 'IN GAIN',
            color: 'ochre',
            value: dsp.inputGainDb,
            min: -24,
            max: 24,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
          },
          {
            id: 'lpfHz',
            label: 'LPF FRQ',
            color: 'silver',
            value: dsp.lpfHz,
            min: 1000,
            max: 20000,
            step: 100,
            defaultValue: 18500,
            logScale: true,
            valueText: `${(dsp.lpfHz / 1000).toFixed(1)}k`,
          },
          {
            id: 'deEssDb',
            label: 'DE-ESS',
            color: 'orange',
            value: dsp.deEsserDb,
            min: -18,
            max: 0,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.deEsserDb.toFixed(1)}dB`,
          },
        ];
      }

      if (eqBand === 'low') {
        return [
          {
            id: 'lowFreq',
            label: 'LOW FRQ',
            color: 'blue',
            value: dsp.eqLow.freq,
            min: 40,
            max: 400,
            step: 5,
            defaultValue: 110,
            logScale: true,
            valueText: `${Math.round(dsp.eqLow.freq)}Hz`,
          },
          {
            id: 'eqLowGain',
            label: 'LOW GN',
            color: 'ochre',
            value: dsp.eqLow.gain,
            min: -15,
            max: 15,
            step: 0.2,
            defaultValue: 0,
            valueText: `${dsp.eqLow.gain >= 0 ? '+' : ''}${dsp.eqLow.gain.toFixed(1)}dB`,
          },
          {
            id: 'hpfHz',
            label: 'HPF CUT',
            color: 'silver',
            value: dsp.hpfHz,
            min: 20,
            max: 1000,
            step: 5,
            defaultValue: 60,
            logScale: true,
            valueText: `${Math.round(dsp.hpfHz)}Hz`,
          },
          {
            id: 'inGain',
            label: 'IN GAIN',
            color: 'orange',
            value: dsp.inputGainDb,
            min: -24,
            max: 24,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
          },
        ];
      }

      if (eqBand === 'lmid') {
        return [
          {
            id: 'lmidFreq',
            label: 'LMID FRQ',
            color: 'blue',
            value: dsp.eqLowMid.freq,
            min: 150,
            max: 2000,
            step: 10,
            defaultValue: 420,
            logScale: true,
            valueText: `${Math.round(dsp.eqLowMid.freq)}Hz`,
          },
          {
            id: 'eqLmidGain',
            label: 'LMID GN',
            color: 'ochre',
            value: dsp.eqLowMid.gain,
            min: -15,
            max: 15,
            step: 0.2,
            defaultValue: 0,
            valueText: `${dsp.eqLowMid.gain >= 0 ? '+' : ''}${dsp.eqLowMid.gain.toFixed(1)}dB`,
          },
          {
            id: 'lmidQ',
            label: 'LMID Q',
            color: 'silver',
            value: dsp.eqLowMid.q,
            min: 0.3,
            max: 12,
            step: 0.1,
            defaultValue: 1.4,
            valueText: dsp.eqLowMid.q.toFixed(1),
          },
          {
            id: 'inGain',
            label: 'IN GAIN',
            color: 'orange',
            value: dsp.inputGainDb,
            min: -24,
            max: 24,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
          },
        ];
      }

      if (eqBand === 'hmid') {
        return [
          {
            id: 'hmidFreq',
            label: 'HMID FRQ',
            color: 'blue',
            value: dsp.eqHighMid.freq,
            min: 800,
            max: 8000,
            step: 25,
            defaultValue: 2800,
            logScale: true,
            valueText: `${(dsp.eqHighMid.freq / 1000).toFixed(2)}k`,
          },
          {
            id: 'eqHmidGain',
            label: 'HMID GN',
            color: 'ochre',
            value: dsp.eqHighMid.gain,
            min: -15,
            max: 15,
            step: 0.2,
            defaultValue: 0,
            valueText: `${dsp.eqHighMid.gain >= 0 ? '+' : ''}${dsp.eqHighMid.gain.toFixed(1)}dB`,
          },
          {
            id: 'hmidQ',
            label: 'HMID Q',
            color: 'silver',
            value: dsp.eqHighMid.q,
            min: 0.3,
            max: 12,
            step: 0.1,
            defaultValue: 1.2,
            valueText: dsp.eqHighMid.q.toFixed(1),
          },
          {
            id: 'inGain',
            label: 'IN GAIN',
            color: 'orange',
            value: dsp.inputGainDb,
            min: -24,
            max: 24,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
          },
        ];
      }

      if (eqBand === 'high') {
        return [
          {
            id: 'highFreq',
            label: 'AIR FRQ',
            color: 'blue',
            value: dsp.eqHigh.freq,
            min: 3000,
            max: 16000,
            step: 100,
            defaultValue: 8500,
            logScale: true,
            valueText: `${(dsp.eqHigh.freq / 1000).toFixed(1)}k`,
          },
          {
            id: 'eqHighGain',
            label: 'AIR GN',
            color: 'ochre',
            value: dsp.eqHigh.gain,
            min: -15,
            max: 15,
            step: 0.2,
            defaultValue: 0,
            valueText: `${dsp.eqHigh.gain >= 0 ? '+' : ''}${dsp.eqHigh.gain.toFixed(1)}dB`,
          },
          {
            id: 'lpfHz',
            label: 'LPF CUT',
            color: 'silver',
            value: dsp.lpfHz,
            min: 1000,
            max: 20000,
            step: 100,
            defaultValue: 18500,
            logScale: true,
            valueText: `${(dsp.lpfHz / 1000).toFixed(1)}k`,
          },
          {
            id: 'deEssDb',
            label: 'DE-ESS',
            color: 'orange',
            value: dsp.deEsserDb,
            min: -18,
            max: 0,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.deEsserDb.toFixed(1)}dB`,
          },
        ];
      }

      if (eqBand === 'lpf') {
        return [
          {
            id: 'lpfHz',
            label: 'LPF FRQ',
            color: 'blue',
            value: dsp.lpfHz,
            min: 1000,
            max: 20000,
            step: 100,
            defaultValue: 18500,
            logScale: true,
            valueText: `${(dsp.lpfHz / 1000).toFixed(1)}k`,
          },
          {
            id: 'hpfHz',
            label: 'HPF FRQ',
            color: 'ochre',
            value: dsp.hpfHz,
            min: 20,
            max: 1000,
            step: 5,
            defaultValue: 60,
            logScale: true,
            valueText: `${Math.round(dsp.hpfHz)}Hz`,
          },
          {
            id: 'deEssFreq',
            label: 'DE-S FRQ',
            color: 'silver',
            value: dsp.deEsserFreqHz,
            min: 4000,
            max: 10000,
            step: 100,
            defaultValue: 6400,
            valueText: `${(dsp.deEsserFreqHz / 1000).toFixed(1)}k`,
          },
          {
            id: 'deEssDb',
            label: 'DE-ESS',
            color: 'orange',
            value: dsp.deEsserDb,
            min: -18,
            max: 0,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.deEsserDb.toFixed(1)}dB`,
          },
        ];
      }

      if (eqBand === 'deess') {
        return [
          {
            id: 'deEssFreq',
            label: 'DE-S FRQ',
            color: 'blue',
            value: dsp.deEsserFreqHz,
            min: 4000,
            max: 10000,
            step: 100,
            defaultValue: 6400,
            valueText: `${(dsp.deEsserFreqHz / 1000).toFixed(1)}k`,
          },
          {
            id: 'deEssDb',
            label: 'DE-ESS',
            color: 'ochre',
            value: dsp.deEsserDb,
            min: -18,
            max: 0,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.deEsserDb.toFixed(1)}dB`,
          },
          {
            id: 'eqHmidGain',
            label: 'HMID GN',
            color: 'silver',
            value: dsp.eqHighMid.gain,
            min: -15,
            max: 15,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.eqHighMid.gain >= 0 ? '+' : ''}${dsp.eqHighMid.gain.toFixed(1)}dB`,
          },
          {
            id: 'inGain',
            label: 'IN GAIN',
            color: 'orange',
            value: dsp.inputGainDb,
            min: -24,
            max: 24,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
          },
        ];
      }

      return [
        {
          id: 'eqLowGain',
          label: 'LOW',
          color: 'blue',
          value: dsp.eqLow.gain,
          min: -15,
          max: 15,
          step: 0.5,
          defaultValue: 0,
          valueText: `${dsp.eqLow.gain >= 0 ? '+' : ''}${dsp.eqLow.gain.toFixed(1)}dB`,
        },
        {
          id: 'eqLmidGain',
          label: 'LOW-MID',
          color: 'ochre',
          value: dsp.eqLowMid.gain,
          min: -15,
          max: 15,
          step: 0.5,
          defaultValue: 0,
          valueText: `${dsp.eqLowMid.gain >= 0 ? '+' : ''}${dsp.eqLowMid.gain.toFixed(1)}dB`,
        },
        {
          id: 'eqHmidGain',
          label: 'HI-MID',
          color: 'silver',
          value: dsp.eqHighMid.gain,
          min: -15,
          max: 15,
          step: 0.5,
          defaultValue: 0,
          valueText: `${dsp.eqHighMid.gain >= 0 ? '+' : ''}${dsp.eqHighMid.gain.toFixed(1)}dB`,
        },
        {
          id: 'eqHighGain',
          label: 'AIR / HI',
          color: 'orange',
          value: dsp.eqHigh.gain,
          min: -15,
          max: 15,
          step: 0.5,
          defaultValue: 0,
          valueText: `${dsp.eqHigh.gain >= 0 ? '+' : ''}${dsp.eqHigh.gain.toFixed(1)}dB`,
        },
      ];
    }

    if (mode === 'DYN') {
      if (dynBank === 'GATE') {
        return [
          {
            id: 'gateDb',
            label: 'GATE THR',
            color: 'blue',
            value: dsp.noiseGateDb,
            min: -80,
            max: -20,
            step: 1,
            defaultValue: -80,
            valueText: dsp.noiseGateDb <= -79.5 ? 'OFF' : `${dsp.noiseGateDb}dB`,
          },
          {
            id: 'gateRel',
            label: 'GATE REL',
            color: 'ochre',
            value: dsp.gateReleaseMs,
            min: 20,
            max: 600,
            step: 10,
            defaultValue: 140,
            valueText: `${Math.round(dsp.gateReleaseMs)}ms`,
          },
          {
            id: 'deEssDb',
            label: 'DE-ESSER',
            color: 'silver',
            value: dsp.deEsserDb,
            min: -18,
            max: 0,
            step: 0.5,
            defaultValue: 0,
            valueText: `${dsp.deEsserDb.toFixed(1)}dB`,
          },
          {
            id: 'tapeDrive',
            label: 'TAPE SAT',
            color: 'orange',
            value: dsp.tapeDrive,
            min: 0,
            max: 100,
            step: 1,
            defaultValue: 12,
            valueText: `${Math.round(dsp.tapeDrive)}%`,
          },
        ];
      }

      return [
        {
          id: 'compThresh',
          label: 'THRESH',
          color: 'blue',
          value: dsp.compThresholdDb,
          min: -50,
          max: 0,
          step: 1,
          defaultValue: -18,
          valueText: `${dsp.compThresholdDb}dB`,
        },
        {
          id: 'compRatio',
          label: 'RATIO',
          color: 'ochre',
          value: dsp.compRatio,
          min: 1,
          max: 20,
          step: 0.5,
          defaultValue: 3.0,
          valueText: `${dsp.compRatio.toFixed(1)}:1`,
        },
        {
          id: 'compAttack',
          label: 'ATTACK',
          color: 'silver',
          value: dsp.compAttackMs,
          min: 1,
          max: 100,
          step: 1,
          defaultValue: 12,
          valueText: `${Math.round(dsp.compAttackMs)}ms`,
        },
        {
          id: 'compMakeup',
          label: 'MAKEUP',
          color: 'orange',
          value: dsp.compMakeupDb,
          min: -6,
          max: 24,
          step: 0.5,
          defaultValue: 2,
          valueText: `${dsp.compMakeupDb >= 0 ? '+' : ''}${dsp.compMakeupDb.toFixed(1)}dB`,
        },
      ];
    }

    if (mode === 'FX') {
      if (fxBank === 'SPACE') {
        return [
          {
            id: 'reverbMix',
            label: 'SPACE MIX',
            color: 'blue',
            value: dsp.reverbMix,
            min: 0,
            max: 100,
            step: 1,
            defaultValue: 0,
            valueText: `${Math.round(dsp.reverbMix)}%`,
          },
          {
            id: 'tapeDrive',
            label: 'TAPE SAT',
            color: 'ochre',
            value: dsp.tapeDrive,
            min: 0,
            max: 100,
            step: 1,
            defaultValue: 12,
            valueText: `${Math.round(dsp.tapeDrive)}%`,
          },
          {
            id: 'pan',
            label: 'PAN L/R',
            color: 'silver',
            value: dsp.pan,
            min: -1,
            max: 1,
            step: 0.05,
            defaultValue: 0,
            valueText:
              Math.abs(dsp.pan) < 0.03
                ? 'CENTER'
                : dsp.pan < 0
                  ? `L${Math.round(-dsp.pan * 100)}`
                  : `R${Math.round(dsp.pan * 100)}`,
          },
          {
            id: 'phase',
            label: 'PHASE Ø',
            color: 'orange',
            value: dsp.phaseInvert ? 1 : 0,
            min: 0,
            max: 1,
            step: 1,
            defaultValue: 0,
            valueText: dsp.phaseInvert ? 'INVERT' : 'NORMAL',
          },
        ];
      }

      return [
        {
          id: 'speed',
          label: 'SPEED',
          color: 'blue',
          value: dsp.speed,
          min: 0.5,
          max: 2.0,
          step: 0.02,
          defaultValue: 1.0,
          valueText: `${dsp.speed.toFixed(2)}x`,
        },
        {
          id: 'pitch',
          label: 'PITCH ST',
          color: 'ochre',
          value: dsp.pitchSemitones,
          min: -12,
          max: 12,
          step: 0.5,
          defaultValue: 0,
          valueText: `${dsp.pitchSemitones >= 0 ? '+' : ''}${dsp.pitchSemitones.toFixed(1)}`,
        },
        {
          id: 'tapeDrive',
          label: 'SATURATE',
          color: 'silver',
          value: dsp.tapeDrive,
          min: 0,
          max: 100,
          step: 1,
          defaultValue: 12,
          valueText: `${Math.round(dsp.tapeDrive)}%`,
        },
        {
          id: 'reverbMix',
          label: 'SPACE',
          color: 'orange',
          value: dsp.reverbMix,
          min: 0,
          max: 100,
          step: 1,
          defaultValue: 0,
          valueText: `${Math.round(dsp.reverbMix)}%`,
        },
      ];
    }

    // CONV & MEMO master quick trim/output encoders
    return [
      {
        id: 'inGain',
        label: 'MASTER',
        color: 'blue',
        value: dsp.inputGainDb,
        min: -24,
        max: 24,
        step: 0.5,
        defaultValue: 0,
        valueText: `${dsp.inputGainDb >= 0 ? '+' : ''}${dsp.inputGainDb.toFixed(1)}dB`,
      },
      {
        id: 'compMakeup',
        label: 'OUTPUT',
        color: 'ochre',
        value: dsp.compMakeupDb,
        min: -6,
        max: 24,
        step: 0.5,
        defaultValue: 2,
        valueText: `${dsp.compMakeupDb >= 0 ? '+' : ''}${dsp.compMakeupDb.toFixed(1)}dB`,
      },
      {
        id: 'speed',
        label: 'SPEED',
        color: 'silver',
        value: dsp.speed,
        min: 0.5,
        max: 2.0,
        step: 0.02,
        defaultValue: 1.0,
        valueText: `${dsp.speed.toFixed(2)}x`,
      },
      {
        id: 'reverbMix',
        label: 'SPACE',
        color: 'orange',
        value: dsp.reverbMix,
        min: 0,
        max: 100,
        step: 1,
        defaultValue: 0,
        valueText: `${Math.round(dsp.reverbMix)}%`,
      },
    ];
  }, [activeMemo, mode, tapeBank, eqBand, dynBank, fxBank, playheadSec]);

  const handleEncoderChange = useCallback(
    (id: string, val: number) => {
      switch (id) {
        case 'inSec':
          flashLed(`${val.toFixed(1)}S`);
          updateActiveMemo((m) => ({
            ...m,
            inSec: Math.max(0, Math.min(m.outSec - 0.1, val)),
          }));
          break;
        case 'outSec':
          flashLed(`${val.toFixed(1)}S`);
          updateActiveMemo((m) => ({
            ...m,
            outSec: Math.min(m.durationSec, Math.max(m.inSec + 0.1, val)),
          }));
          break;
        case 'fadeIn':
          flashLed(`FI${val.toFixed(1)}`);
          updateActiveMemo((m) => ({ ...m, fadeInSec: val }));
          break;
        case 'fadeOut':
          flashLed(`FO${val.toFixed(1)}`);
          updateActiveMemo((m) => ({ ...m, fadeOutSec: val }));
          break;
        case 'scrub':
          flashLed(`${val.toFixed(1)}S`);
          audioEngine.setPlayhead(val);
          setPlayheadSec(val);
          break;
        case 'inGain':
          flashLed(`${val >= 0 ? '+' : ''}${val.toFixed(1)}DB`);
          handleUpdateDsp({ inputGainDb: val });
          break;
        case 'speed':
          flashLed(`${val.toFixed(2)}X`);
          handleUpdateDsp({ speed: val });
          break;
        case 'pitch':
          flashLed(`${val >= 0 ? '+' : ''}${val.toFixed(1)}ST`);
          handleUpdateDsp({ pitchSemitones: val, tapeLink: false });
          break;
        case 'eqLowGain':
        case 'eqLmidGain':
        case 'eqHmidGain':
        case 'eqHighGain':
          flashLed(`${val >= 0 ? '+' : ''}${val.toFixed(1)}DB`);
          if (id === 'eqLowGain') handleUpdateDsp({ eqLow: { ...activeMemo.dsp.eqLow, gain: val } });
          else if (id === 'eqLmidGain') handleUpdateDsp({ eqLowMid: { ...activeMemo.dsp.eqLowMid, gain: val } });
          else if (id === 'eqHmidGain') handleUpdateDsp({ eqHighMid: { ...activeMemo.dsp.eqHighMid, gain: val } });
          else handleUpdateDsp({ eqHigh: { ...activeMemo.dsp.eqHigh, gain: val } });
          break;
        case 'lowFreq':
        case 'lmidFreq':
        case 'hmidFreq':
        case 'highFreq':
        case 'hpfHz':
        case 'lpfHz':
        case 'deEssFreq':
          flashLed(val >= 1000 ? `${(val / 1000).toFixed(1)}KHZ` : `${Math.round(val)}HZ`);
          if (id === 'lowFreq') handleUpdateDsp({ eqLow: { ...activeMemo.dsp.eqLow, freq: val } });
          else if (id === 'lmidFreq') handleUpdateDsp({ eqLowMid: { ...activeMemo.dsp.eqLowMid, freq: val } });
          else if (id === 'hmidFreq') handleUpdateDsp({ eqHighMid: { ...activeMemo.dsp.eqHighMid, freq: val } });
          else if (id === 'highFreq') handleUpdateDsp({ eqHigh: { ...activeMemo.dsp.eqHigh, freq: val } });
          else if (id === 'hpfHz') handleUpdateDsp({ hpfHz: val });
          else if (id === 'lpfHz') handleUpdateDsp({ lpfHz: val });
          else handleUpdateDsp({ deEsserFreqHz: val });
          break;
        case 'lmidQ':
        case 'hmidQ':
          flashLed(`Q ${val.toFixed(1)}`);
          if (id === 'lmidQ') handleUpdateDsp({ eqLowMid: { ...activeMemo.dsp.eqLowMid, q: val } });
          else handleUpdateDsp({ eqHighMid: { ...activeMemo.dsp.eqHighMid, q: val } });
          break;
        case 'deEssDb':
          flashLed(`${val.toFixed(1)}DB`);
          handleUpdateDsp({ deEsserDb: val });
          break;
        case 'compThresh':
          flashLed(`${Math.round(val)}DB`);
          handleUpdateDsp({ compThresholdDb: val });
          break;
        case 'compRatio':
          flashLed(`${val.toFixed(1)}:1`);
          handleUpdateDsp({ compRatio: val });
          break;
        case 'compAttack':
          flashLed(`${Math.round(val)}MS`);
          handleUpdateDsp({ compAttackMs: val });
          break;
        case 'compMakeup':
          flashLed(`${val >= 0 ? '+' : ''}${val.toFixed(1)}DB`);
          handleUpdateDsp({ compMakeupDb: val });
          break;
        case 'gateDb':
          flashLed(val <= -79.5 ? 'GT OFF' : `${Math.round(val)}DB`);
          handleUpdateDsp({ noiseGateDb: val });
          break;
        case 'gateRel':
          flashLed(`${Math.round(val)}MS`);
          handleUpdateDsp({ gateReleaseMs: val });
          break;
        case 'tapeDrive':
          flashLed(`SAT${Math.round(val)}`);
          handleUpdateDsp({ tapeDrive: val });
          break;
        case 'reverbMix':
          flashLed(`REV${Math.round(val)}`);
          handleUpdateDsp({ reverbMix: val });
          break;
        case 'pan':
          flashLed(Math.abs(val) < 0.03 ? 'CENTER' : val < 0 ? `L ${Math.round(-val * 100)}` : `R ${Math.round(val * 100)}`);
          handleUpdateDsp({ pan: val });
          break;
        case 'phase':
          flashLed(val >= 0.5 ? 'INV' : 'NORM');
          handleUpdateDsp({ phaseInvert: val >= 0.5 });
          break;
      }
    },
    [activeMemo.dsp, flashLed, handleUpdateDsp, updateActiveMemo]
  );

  // Transport actions
  const handleTogglePlay = async () => {
    if (audioEngine.isRecording()) return;
    if (audioEngine.isPlaying()) {
      audioEngine.pause();
      setIsPlaying(false);
    } else {
      await audioEngine.play(activeMemo);
      setIsPlaying(true);
    }
  };

  const handleStop = () => {
    if (audioEngine.isRecording()) {
      void handleToggleRecord();
      return;
    }
    audioEngine.stop();
    setIsPlaying(false);
    setPlayheadSec(activeMemo.inSec);
  };

  const handleToggleRecord = async () => {
    if (audioEngine.isRecording()) {
      mechSfx.playRecChirp(false);
      const captured = audioEngine.stopRecording();
      setIsRecording(false);
      if (captured) {
        const nextReel = memos.reduce((acc, m) => Math.max(acc, m.reelNumber), 0) + 1;
        const newMemo: MemoRecord = {
          id: `memo-${Date.now()}`,
          reelNumber: nextReel,
          title: `FIELD TAKE ${String(nextReel).padStart(3, '0')}`,
          createdAt: Date.now(),
          sampleRate: captured.sampleRate,
          channels: captured.channels,
          durationSec: captured.durationSec,
          inSec: 0,
          outSec: captured.durationSec,
          fadeInSec: 0,
          fadeOutSec: 0,
          cues: [],
          dsp: { ...DEFAULT_DSP_PARAMS },
          favorite: false,
          sourceInfo: `${(captured.sampleRate / 1000).toFixed(1)}kHz / 32f MIC`,
        };
        setMemos((prev) => [...prev, newMemo]);
        setActiveMemoId(newMemo.id);
        setPlayheadSec(0);
        void saveMemoToDb(newMemo);
      }
      return;
    }

    try {
      mechSfx.playRecChirp(true);
      setMode('TAPE');
      await audioEngine.startRecording(selectedMicId || undefined, recHpf80Hz);
      setIsRecording(true);
      setRecordingSec(0);
    } catch (err) {
      setIsRecording(false);
      alert(err instanceof Error ? err.message : 'Unable to start microphone recording.');
    }
  };

  const handleScrubStart = () => {
    wasPlayingBeforeScrubRef.current = audioEngine.isPlaying();
  };

  const handleScrubRate = useCallback(
    (signedRate: number) => {
      if (audioEngine.isRecording()) return;
      if (signedRate > 1.05) flashLed('FF>>', 400);
      else if (signedRate < -0.15) flashLed('<<REV', 400);
      void audioEngine.scrubAtRate(activeMemo, signedRate);
    },
    [activeMemo, flashLed]
  );

  const handleScrubEnd = () => {
    if (audioEngine.isRecording()) return;
    if (wasPlayingBeforeScrubRef.current) {
      void audioEngine.play(activeMemo, audioEngine.getPlayhead());
    } else {
      audioEngine.pause();
    }
  };

  // Waveform non-destructive + undoable operations
  const handleCrop = () => {
    if (activeMemo.outSec - activeMemo.inSec < 0.1) return;
    mechSfx.playKeyDown('normal');
    audioEngine.stop();
    pushUndoSnapshot(activeMemo);
    const nextChs = cropChannels(
      activeMemo.channels,
      activeMemo.sampleRate,
      activeMemo.inSec,
      activeMemo.outSec
    );
    const nextDur = nextChs[0].length / activeMemo.sampleRate;
    const nextCues = shiftCuesAfterCrop(activeMemo.cues, activeMemo.inSec, nextDur);
    updateActiveMemo((m) => ({
      ...m,
      channels: nextChs,
      durationSec: nextDur,
      inSec: 0,
      outSec: nextDur,
      cues: nextCues,
    }));
    setPlayheadSec(0);
  };

  const handleNormalize = () => {
    mechSfx.playKeyDown('normal');
    audioEngine.stop();
    pushUndoSnapshot(activeMemo);
    const nextChs = normalizeChannels(activeMemo.channels, -1.0);
    updateActiveMemo((m) => ({
      ...m,
      channels: nextChs,
    }));
  };

  const handleStripSilence = () => {
    mechSfx.playKeyDown('normal');
    audioEngine.stop();
    pushUndoSnapshot(activeMemo);
    const nextChs = stripSilenceChannels(activeMemo.channels, activeMemo.sampleRate, -42, 130);
    const nextDur = nextChs[0].length / activeMemo.sampleRate;
    updateActiveMemo((m) => ({
      ...m,
      channels: nextChs,
      durationSec: nextDur,
      inSec: 0,
      outSec: nextDur,
    }));
    setPlayheadSec(0);
  };

  const handleAddCue = () => {
    mechSfx.playKeyDown('orange');
    updateActiveMemo((m) => {
      const idx = m.cues.length + 1;
      const newCue = {
        id: `cue-${Date.now()}`,
        label: `M${idx}`,
        timeSec: playheadSec,
        color: CUE_COLORS[(idx - 1) % CUE_COLORS.length],
      };
      return {
        ...m,
        cues: [...m.cues, newCue],
      };
    });
  };

  const handleImportFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    for (const file of arr) {
      try {
        const decoded = await audioEngine.decodeImportedFile(file);
        const nextReel = memos.reduce((acc, m) => Math.max(acc, m.reelNumber), 0) + 1;
        const cleanTitle = file.name.replace(/\.[^.]+$/, '').toUpperCase().slice(0, 26);
        const newMemo: MemoRecord = {
          id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          reelNumber: nextReel,
          title: cleanTitle || `IMPORT ${nextReel}`,
          createdAt: Date.now(),
          sampleRate: decoded.sampleRate,
          channels: decoded.channels,
          durationSec: decoded.durationSec,
          inSec: 0,
          outSec: decoded.durationSec,
          fadeInSec: 0,
          fadeOutSec: 0,
          cues: [],
          dsp: { ...DEFAULT_DSP_PARAMS },
          favorite: false,
          sourceInfo: `IMPORTED ${(decoded.sampleRate / 1000).toFixed(1)}kHz`,
        };
        setMemos((prev) => [...prev, newMemo]);
        setActiveMemoId(newMemo.id);
        setPlayheadSec(0);
        setMode('TAPE');
        void saveMemoToDb(newMemo);
      } catch (err) {
        alert(
          `Could not decode "${file.name}": ${
            err instanceof Error ? err.message : 'Unsupported codec'
          }`
        );
      }
    }
  };

  const handleRunExport = async () => {
    setExportBusy(true);
    setExportError(null);
    flashLed(exportOptions.format.toUpperCase(), 1400);
    try {
      const res = await transcodeMemo(activeMemo, exportOptions, (pct, stage) => {
        setExportProgress({ pct, stage });
      });
      setLastExport(res);
      flashLed('DONE', 1600);
      triggerDownload(res);
    } catch (err) {
      flashLed('ERR', 1600);
      setExportError(err instanceof Error ? err.message : String(err));
    } finally {
      setExportBusy(false);
    }
  };

  const handleShareLastExport = async () => {
    if (!lastExport) return;
    const shared = await shareExportedFile(lastExport);
    if (!shared) {
      triggerDownload(lastExport);
    }
  };

  const handlePrevCue = useCallback(() => {
    const sorted = [...activeMemo.cues].sort((a, b) => a.timeSec - b.timeSec);
    const prev = [...sorted].reverse().find((c) => c.timeSec < playheadSec - 0.15);
    const target = prev ? prev.timeSec : Math.max(0, playheadSec - 1.0);
    audioEngine.setPlayhead(target);
    setPlayheadSec(target);
  }, [activeMemo.cues, playheadSec]);

  const handleNextCue = useCallback(() => {
    const sorted = [...activeMemo.cues].sort((a, b) => a.timeSec - b.timeSec);
    const next = sorted.find((c) => c.timeSec > playheadSec + 0.15);
    const target = next ? next.timeSec : Math.min(activeMemo.durationSec, playheadSec + 1.0);
    audioEngine.setPlayhead(target);
    setPlayheadSec(target);
  }, [activeMemo.cues, activeMemo.durationSec, playheadSec]);

  // Pro Desktop Keyboard Shortcuts (guarded against text input focus)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        void handleToggleRecord();
      } else if (e.code === 'Enter') {
        e.preventDefault();
        handleStop();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        handleAddCue();
      } else if (e.code === 'KeyI') {
        e.preventDefault();
        updateActiveMemo((m) => ({
          ...m,
          inSec: Math.max(0, Math.min(m.outSec - 0.1, playheadSec)),
        }));
      } else if (e.code === 'KeyO') {
        e.preventDefault();
        updateActiveMemo((m) => ({
          ...m,
          outSec: Math.min(m.durationSec, Math.max(m.inSec + 0.1, playheadSec)),
        }));
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        setBypassed((b) => !b);
      } else if (e.code === 'BracketLeft') {
        e.preventDefault();
        handlePrevCue();
      } else if (e.code === 'BracketRight') {
        e.preventDefault();
        handleNextCue();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <HardwareChassis
      finish={finish}
      sfxEnabled={sfxEnabled}
      isPlaying={isPlaying}
      isRecording={isRecording}
      fftBins={telemetry.fftBins}
      peakL={telemetry.peakL}
      peakR={telemetry.peakR}
      clipped={telemetry.clipped}
      ledFlashText={ledFlashText}
      onSelectFinish={(f) => {
        setFinish(f);
        flashLed(f === 'carbon' ? 'BLACK' : 'SILVER');
      }}
      onToggleSfx={() => {
        setSfxEnabled((prev) => {
          const next = !prev;
          mechSfx.setEnabled(next);
          flashLed(next ? 'SFX ON' : 'MUTE');
          return next;
        });
      }}
      onImportFiles={handleImportFiles}
    >
      <OledDisplay
        mode={mode}
        memo={activeMemo}
        memos={memos}
        encoders={encoders}
        telemetry={telemetry}
        playheadSec={playheadSec}
        isPlaying={isPlaying}
        isRecording={isRecording}
        recordingSec={recordingSec}
        bypassed={bypassed}
        canUndo={(undoStack[activeMemo.id]?.length ?? 0) > 0}
        tapeBank={tapeBank}
        eqBand={eqBand}
        eqSolo={eqSolo}
        dynBank={dynBank}
        fxBank={fxBank}
        exportOptions={exportOptions}
        exportBusy={exportBusy}
        exportProgress={exportProgress}
        lastExport={lastExport}
        exportError={exportError}
        micDevices={micDevices}
        selectedMicId={selectedMicId}
        recHpf80Hz={recHpf80Hz}
        onClearClip={() => audioEngine.clearClipLatch()}
        onSeek={(sec) => {
          audioEngine.setPlayhead(sec);
          setPlayheadSec(sec);
        }}
        onUpdateMemoTrim={(patch) => updateActiveMemo((m) => ({ ...m, ...patch }))}
        onUpdateDsp={handleUpdateDsp}
        onCrop={handleCrop}
        onNormalize={handleNormalize}
        onStripSilence={handleStripSilence}
        onAddCue={handleAddCue}
        onUndo={handleUndo}
        onSetTapeBank={setTapeBank}
        onSelectEqBand={(b) => {
          setEqBand(b);
          flashLed(b === 'ALL' ? 'EQ ALL' : b.toUpperCase());
        }}
        onToggleEqSolo={() => {
          setEqSolo((s) => {
            const next = !s;
            flashLed(next ? 'SOLO' : 'UNSOLO');
            return next;
          });
        }}
        onSetDynBank={setDynBank}
        onSetFxBank={setFxBank}
        onChangeExportOptions={(patch) => setExportOptions((prev) => ({ ...prev, ...patch }))}
        onRunExport={handleRunExport}
        onShareLastExport={handleShareLastExport}
        onSelectMemo={(id) => {
          audioEngine.stop();
          setIsPlaying(false);
          setActiveMemoId(id);
          setPlayheadSec(0);
        }}
        onRenameMemo={(id, title) => {
          setMemos((prev) =>
            prev.map((m) => {
              if (m.id !== id) return m;
              const next = { ...m, title };
              void saveMemoToDb(next);
              return next;
            })
          );
        }}
        onToggleFavorite={(id) => {
          setMemos((prev) =>
            prev.map((m) => {
              if (m.id !== id) return m;
              const next = { ...m, favorite: !m.favorite };
              void saveMemoToDb(next);
              return next;
            })
          );
        }}
        onDuplicateMemo={(id) => {
          const src = memos.find((m) => m.id === id);
          if (!src) return;
          const nextReel = memos.reduce((acc, m) => Math.max(acc, m.reelNumber), 0) + 1;
          const copy: MemoRecord = {
            ...src,
            id: `dup-${Date.now()}`,
            reelNumber: nextReel,
            title: `${src.title} COPY`.slice(0, 28),
            createdAt: Date.now(),
            channels: src.channels.map((c) => c.slice()),
            cues: src.cues.map((c) => ({ ...c })),
            dsp: { ...src.dsp },
          };
          setMemos((prev) => [...prev, copy]);
          setActiveMemoId(copy.id);
          void saveMemoToDb(copy);
        }}
        onDeleteMemo={(id) => {
          if (memos.length <= 1) return;
          const remaining = memos.filter((m) => m.id !== id);
          setMemos(remaining);
          if (activeMemoId === id) {
            audioEngine.stop();
            setActiveMemoId(remaining[0].id);
          }
          void deleteMemoFromDb(id);
        }}
        onSelectMic={setSelectedMicId}
        onToggleRecHpf={() => setRecHpf80Hz((v) => !v)}
      />

      <div className="vm7-cnc-grid-bay">
        <RotaryEncoderRow
          encoders={encoders}
          fineMode={fineMode}
          onChange={handleEncoderChange}
        />

        <ModeKeyStrip
          mode={mode}
          bypassed={bypassed}
          fineMode={fineMode}
          onSelectMode={(m) => {
            setMode(m);
            flashLed(m);
          }}
          onToggleBypass={() => {
            setBypassed((b) => {
              const next = !b;
              flashLed(next ? 'BYPASS' : 'DSP ON');
              return next;
            });
          }}
          onToggleFine={() => {
            setFineMode((f) => {
              const next = !f;
              flashLed(next ? 'FINE' : 'COARSE');
              return next;
            });
          }}
        />
      </div>

      <TapeDeckSection
        isPlaying={isPlaying}
        isRecording={isRecording}
        loopEnabled={loopEnabled}
        speed={activeMemo.dsp.speed}
        sampleRate={activeMemo.sampleRate}
        reelNumber={activeMemo.reelNumber}
        monitorVolume={monitorVolume}
        onTogglePlay={handleTogglePlay}
        onToggleRecord={handleToggleRecord}
        onStop={handleStop}
        onToggleLoop={() => setLoopEnabled((l) => !l)}
        onPrevCue={handlePrevCue}
        onNextCue={handleNextCue}
        onChangeMonitorVolume={setMonitorVolume}
        onScrubStart={handleScrubStart}
        onScrubRate={handleScrubRate}
        onScrubEnd={handleScrubEnd}
      />
    </HardwareChassis>
  );
};
