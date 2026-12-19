import React, { useEffect, useRef, useState } from 'react';
import { mechSfx } from '../audio/mechSfx';

interface TapeDeckSectionProps {
  isPlaying: boolean;
  isRecording: boolean;
  loopEnabled: boolean;
  speed: number;
  sampleRate: number;
  reelNumber: number;
  monitorVolume: number;
  onTogglePlay: () => void;
  onToggleRecord: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onPrevCue: () => void;
  onNextCue: () => void;
  onChangeMonitorVolume: (vol: number) => void;
  onScrubStart: () => void;
  onScrubRate: (signedRate: number) => void;
  onScrubEnd: () => void;
}

export const TapeDeckSection: React.FC<TapeDeckSectionProps> = ({
  isPlaying,
  isRecording,
  loopEnabled,
  speed,
  sampleRate,
  reelNumber,
  monitorVolume,
  onTogglePlay,
  onToggleRecord,
  onStop,
  onToggleLoop,
  onPrevCue,
  onNextCue,
  onChangeMonitorVolume,
  onScrubStart,
  onScrubRate,
  onScrubEnd,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const rotorRef = useRef<HTMLDivElement>(null);
  const angleRef = useRef(0);
  const isGrabbingRef = useRef(false);
  const prevPointerAngleRef = useRef(0);
  const lastMoveTimeRef = useRef(0);
  const angularVelRef = useRef(0);
  const rockerRateRef = useRef(0);
  const [rockerTilt, setRockerTilt] = useState<'none' | 'up' | 'down'>('none');

  const volDragRef = useRef<{ startCoord: number; startVol: number; axis: 'x' | 'y' } | null>(null);

  // Motorized wheel animation + inertia decay loop
  useEffect(() => {
    let rafId = 0;
    let lastPerf = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastPerf) / 1000);
      lastPerf = now;

      if (isGrabbingRef.current) {
        if (now - lastMoveTimeRef.current > 45) {
          angularVelRef.current *= 0.7;
          const rate = angularVelRef.current / 2.8;
          onScrubRate(Math.abs(rate) < 0.08 ? 0 : rate);
        }
      } else if (Math.abs(rockerRateRef.current) > 0.05) {
        angleRef.current += rockerRateRef.current * 270 * dt;
      } else if (isPlaying || isRecording) {
        angleRef.current += 270 * speed * dt;
      } else if (Math.abs(angularVelRef.current) > 0.08) {
        angleRef.current += ((angularVelRef.current * 180) / Math.PI) * dt;
        angularVelRef.current *= Math.pow(0.06, dt);
      } else {
        angularVelRef.current = 0;
      }

      if (rotorRef.current) {
        rotorRef.current.style.transform = `rotate(${angleRef.current % 360}deg)`;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isRecording, speed, onScrubRate]);

  const computePointerAngle = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  };

  const handleRockerUpdate = (clientY: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const rel = ((clientY - rect.top) / rect.height) * 2 - 1;
    if (Math.abs(rel) < 0.14) {
      rockerRateRef.current = 0;
      setRockerTilt('none');
      onScrubRate(0);
      return;
    }

    if (rel < 0) {
      const strength = Math.min(1, (-rel - 0.14) / 0.86);
      const rate = 1.15 + strength * 2.1;
      rockerRateRef.current = rate;
      setRockerTilt('up');
      onScrubRate(rate);
    } else {
      const strength = Math.min(1, (rel - 0.14) / 0.86);
      const rate = -(0.6 + strength * 2.2);
      rockerRateRef.current = rate;
      setRockerTilt('down');
      onScrubRate(rate);
    }
  };

  const crosshairTopPct = Math.max(12, Math.min(84, (1 - monitorVolume / 1.25) * 72 + 12));

  return (
    <section className="vm7-tape-deck" aria-label="TP-7 Tape Deck Controls">
      {/* Protruding Left Edge T-Arm Mechanical Rocker */}
      <div
        className="vm7-rocker-anchor"
        role="slider"
        aria-label="Varispeed and Reverse Rewind Rocker"
        aria-valuemin={-2.8}
        aria-valuemax={3.2}
        aria-valuenow={0}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          mechSfx.playClutchEngage();
          onScrubStart();
          handleRockerUpdate(e.clientY, e.currentTarget);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 0 && e.pointerType === 'mouse') return;
          if (rockerTilt !== 'none' || e.currentTarget.hasPointerCapture(e.pointerId)) {
            handleRockerUpdate(e.clientY, e.currentTarget);
          }
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          rockerRateRef.current = 0;
          setRockerTilt('none');
          mechSfx.playClutchRelease();
          onScrubEnd();
        }}
        onPointerCancel={() => {
          rockerRateRef.current = 0;
          setRockerTilt('none');
          onScrubEnd();
        }}
        title="Hold Top: Fast Forward · Hold Bottom: Reverse Rewind"
      >
        <div className="vm7-rocker-neck" />
        <div
          className={`vm7-rocker-arm ${
            rockerTilt === 'up' ? 'tilt-up' : rockerTilt === 'down' ? 'tilt-down' : ''
          }`}
        />
      </div>

      {/* Etched Rocker Direction Icons on Left Chassis Margin */}
      <div className="vm7-rocker-etch-marks" aria-hidden="true">
        <span>▲▲</span>
        <span>R▼</span>
      </div>

      {/* Center Spun-Aluminum Single-Groove Platter + Rim Controls */}
      <div className="vm7-wheel-stage">
        <div
          ref={wheelRef}
          className="vm7-wheel-well"
          role="slider"
          aria-label="Motorized Aluminum Tape Platter"
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            isGrabbingRef.current = true;
            prevPointerAngleRef.current = computePointerAngle(e.clientX, e.clientY);
            lastMoveTimeRef.current = performance.now();
            angularVelRef.current = 0;
            mechSfx.playClutchEngage();
            onScrubStart();
          }}
          onPointerMove={(e) => {
            if (!isGrabbingRef.current) return;
            const now = performance.now();
            const dt = Math.max(0.004, (now - lastMoveTimeRef.current) / 1000);
            const nextAngle = computePointerAngle(e.clientX, e.clientY);
            let delta = nextAngle - prevPointerAngleRef.current;
            while (delta > Math.PI) delta -= 2 * Math.PI;
            while (delta < -Math.PI) delta += 2 * Math.PI;

            prevPointerAngleRef.current = nextAngle;
            lastMoveTimeRef.current = now;

            angleRef.current += (delta * 180) / Math.PI;
            const instVel = delta / dt;
            angularVelRef.current = angularVelRef.current * 0.45 + instVel * 0.55;

            const signedRate = Math.max(-3.2, Math.min(3.2, angularVelRef.current / 3.4));
            onScrubRate(Math.abs(signedRate) < 0.08 ? 0 : signedRate);
          }}
          onPointerUp={(e) => {
            if (!isGrabbingRef.current) return;
            isGrabbingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            mechSfx.playClutchRelease();
            onScrubEnd();
          }}
          onPointerCancel={() => {
            isGrabbingRef.current = false;
            onScrubEnd();
          }}
          title="Touch & Spin Platter to Scrub Forward / Reverse"
        >
          <div className="vm7-wheel-disc">
            <div ref={rotorRef} className="vm7-wheel-rotor">
              <div className="vm7-wheel-groove" />
              <span className="vm7-wheel-etch-tl">{Math.round(sampleRate / 1000)}/32</span>
              <span className="vm7-wheel-etch-br">
                {String(reelNumber).padStart(2, '0')} ⚭ [M]
              </span>
            </div>

            <div className="vm7-wheel-hub">
              <span
                className="vm7-hub-dimple"
                style={{ top: '7px', left: '50%', marginLeft: '-1.5px' }}
              />
              <span className="vm7-hub-dimple" style={{ bottom: '10px', left: '9px' }} />
              <span className="vm7-hub-dimple" style={{ bottom: '10px', right: '9px' }} />
            </div>
          </div>
        </div>

        {/* Lower Rim Nested Circular Buttons (Loop, -, +) */}
        <button
          type="button"
          className={`vm7-rim-btn loop ${loopEnabled ? 'active' : ''}`}
          onPointerDown={() => mechSfx.playKeyDown('normal')}
          onClick={onToggleLoop}
          aria-pressed={loopEnabled}
          title="Toggle IN/OUT Loop"
        >
          ↻
        </button>

        <button
          type="button"
          className="vm7-rim-btn minus"
          onPointerDown={() => mechSfx.playKeyDown('normal')}
          onClick={onPrevCue}
          title="Previous Cue / -1.0s (Shortcut: [ )"
          aria-label="Previous Cue"
        >
          −
        </button>

        <button
          type="button"
          className="vm7-rim-btn plus"
          onPointerDown={() => mechSfx.playKeyDown('normal')}
          onClick={onNextCue}
          title="Next Cue / +1.0s (Shortcut: ] )"
          aria-label="Next Cue"
        >
          +
        </button>
      </div>

      {/* Bottom Edge-to-Edge Flush Rectangular Aluminum Transport Paddles (● | ▶ | ■ | ┼┼) */}
      <div className="vm7-paddles-row">
        <button
          type="button"
          className={`vm7-paddle ${isRecording ? 'recording' : ''}`}
          onPointerDown={() => mechSfx.playKeyDown('orange')}
          onClick={onToggleRecord}
          aria-pressed={isRecording}
          aria-label={isRecording ? 'Stop Recording' : 'Record'}
          title="Record 32-bit Float PCM (Shortcut: R)"
        >
          <span className="vm7-paddle-rec-dot" />
        </button>

        <button
          type="button"
          className={`vm7-paddle ${isPlaying ? 'playing' : ''}`}
          onPointerDown={() => mechSfx.playKeyDown('normal')}
          onClick={onTogglePlay}
          aria-pressed={isPlaying}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          title="Play / Pause (Shortcut: Space)"
        >
          <span className="vm7-paddle-play-icon">{isPlaying ? '❚❚' : '▶'}</span>
        </button>

        <button
          type="button"
          className="vm7-paddle"
          onPointerDown={() => mechSfx.playKeyDown('normal')}
          onClick={onStop}
          aria-label="Stop"
          title="Stop & Return to IN (Shortcut: Enter)"
        >
          <span className="vm7-paddle-stop-sq" />
        </button>

        {/* Right Crosshair Tactile Master Volume Slot */}
        <div
          className="vm7-crosshair-slot"
          role="slider"
          aria-label="Master Monitor Volume Slot"
          aria-valuemin={0}
          aria-valuemax={125}
          aria-valuenow={Math.round(monitorVolume * 100)}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            volDragRef.current = { startCoord: e.clientY, startVol: monitorVolume, axis: 'y' };
          }}
          onPointerMove={(e) => {
            const st = volDragRef.current;
            if (!st || st.axis !== 'y') return;
            const next = Math.max(0, Math.min(1.25, st.startVol + (st.startCoord - e.clientY) / 110));
            onChangeMonitorVolume(next);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            volDragRef.current = null;
          }}
          onDoubleClick={() => onChangeMonitorVolume(1.0)}
          title={`Master Monitor Level: ${Math.round(monitorVolume * 100)}% (Drag vertically · Double-tap 100%)`}
        >
          <span className="vm7-slot-groove" />
          <span className="vm7-slot-groove" />
          <span className="vm7-slot-crosshair" style={{ top: `${crosshairTopPct}%` }} />
        </div>
      </div>

      {/* Protruding Bottom-Right Diamond-Knurled Master Cylinder Knob */}
      <div
        className="vm7-knurled-knob"
        role="slider"
        aria-label="Master Knurled Volume Cylinder"
        aria-valuemin={0}
        aria-valuemax={125}
        aria-valuenow={Math.round(monitorVolume * 100)}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          volDragRef.current = { startCoord: e.clientX, startVol: monitorVolume, axis: 'x' };
        }}
        onPointerMove={(e) => {
          const st = volDragRef.current;
          if (!st || st.axis !== 'x') return;
          const next = Math.max(0, Math.min(1.25, st.startVol + (e.clientX - st.startCoord) / 110));
          onChangeMonitorVolume(next);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          volDragRef.current = null;
        }}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.04 : -0.04;
          onChangeMonitorVolume(Math.max(0, Math.min(1.25, monitorVolume + delta)));
        }}
        onDoubleClick={() => onChangeMonitorVolume(1.0)}
        title={`Master Monitor Knob: ${Math.round(monitorVolume * 100)}%`}
      />
    </section>
  );
};
