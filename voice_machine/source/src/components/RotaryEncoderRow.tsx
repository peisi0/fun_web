import React, { useRef } from 'react';
import { EncoderDef } from '../types/audio';
import { mechSfx } from '../audio/mechSfx';

interface RotaryEncoderRowProps {
  encoders: EncoderDef[];
  fineMode: boolean;
  onChange: (id: string, nextValue: number) => void;
}

export const RotaryEncoderRow: React.FC<RotaryEncoderRowProps> = ({
  encoders,
  fineMode,
  onChange,
}) => {
  const dragStateRef = useRef<{
    id: string;
    startY: number;
    startVal: number;
    lastTickVal: number;
  } | null>(null);

  const clampAndQuantize = (enc: EncoderDef, raw: number): number => {
    const clamped = Math.max(enc.min, Math.min(enc.max, raw));
    const steps = Math.round((clamped - enc.min) / enc.step);
    const quantized = enc.min + steps * enc.step;
    return Number(Math.max(enc.min, Math.min(enc.max, quantized)).toFixed(4));
  };

  const normRatio = (enc: EncoderDef): number => {
    if (enc.logScale && enc.min > 0) {
      const a = Math.log(enc.min);
      const b = Math.log(enc.max);
      return (Math.log(Math.max(enc.min, enc.value)) - a) / (b - a);
    }
    return (enc.value - enc.min) / Math.max(1e-6, enc.max - enc.min);
  };

  const applyDeltaNorm = (enc: EncoderDef, baseVal: number, deltaNorm: number): number => {
    if (enc.logScale && enc.min > 0) {
      const a = Math.log(enc.min);
      const b = Math.log(enc.max);
      const baseNorm = (Math.log(Math.max(enc.min, baseVal)) - a) / (b - a);
      const nextNorm = Math.max(0, Math.min(1, baseNorm + deltaNorm));
      const raw = Math.exp(a + nextNorm * (b - a));
      return clampAndQuantize(enc, raw);
    }
    const span = enc.max - enc.min;
    return clampAndQuantize(enc, baseVal + deltaNorm * span);
  };

  return (
    <section className="vm7-encoders-row" aria-label="4 Field System Rotary Encoders">
      {encoders.map((enc) => {
        const ratio = normRatio(enc);
        const angleDeg = -135 + ratio * 270;

        return (
          <div
            key={enc.id}
            className="vm7-encoder-cell"
            role="slider"
            aria-label={enc.label}
            aria-valuemin={enc.min}
            aria-valuemax={enc.max}
            aria-valuenow={enc.value}
            tabIndex={0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dragStateRef.current = {
                id: enc.id,
                startY: e.clientY,
                startVal: enc.value,
                lastTickVal: enc.value,
              };
            }}
            onPointerMove={(e) => {
              const st = dragStateRef.current;
              if (!st || st.id !== enc.id) return;
              const sensitivity = fineMode ? 650 : 190;
              const deltaNorm = (st.startY - e.clientY) / sensitivity;
              const next = applyDeltaNorm(enc, st.startVal, deltaNorm);
              if (next !== st.lastTickVal) {
                mechSfx.playEncoderTick(next > st.lastTickVal ? 1 : -1);
                st.lastTickVal = next;
                onChange(enc.id, next);
              }
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              dragStateRef.current = null;
            }}
            onPointerCancel={() => {
              dragStateRef.current = null;
            }}
            onWheel={(e) => {
              e.preventDefault();
              const dir = e.deltaY < 0 ? 1 : -1;
              const deltaNorm = dir * (fineMode ? 0.004 : 0.02);
              const next = applyDeltaNorm(enc, enc.value, deltaNorm);
              if (next !== enc.value) {
                mechSfx.playEncoderTick(dir > 0 ? 1 : -1);
                onChange(enc.id, next);
              }
            }}
            onDoubleClick={() => {
              mechSfx.playKeyDown('normal');
              onChange(enc.id, enc.defaultValue);
            }}
            title={`${enc.label}: ${enc.valueText} (Drag vertically · Scroll · Double-tap reset)`}
          >
            <div className="vm7-encoder-collar">
              <div
                className={`vm7-encoder-stem ${enc.color}`}
                style={{ transform: `rotate(${angleDeg}deg)` }}
              >
                <span className="vm7-encoder-slot" />
              </div>
            </div>
            <span className="vm7-encoder-micro-label">{enc.label}</span>
          </div>
        );
      })}
    </section>
  );
};
