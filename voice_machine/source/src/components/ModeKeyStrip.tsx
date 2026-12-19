import React from 'react';
import { HardwareMode } from '../types/audio';
import { mechSfx } from '../audio/mechSfx';

interface ModeKeyStripProps {
  mode: HardwareMode;
  bypassed: boolean;
  fineMode: boolean;
  onSelectMode: (mode: HardwareMode) => void;
  onToggleBypass: () => void;
  onToggleFine: () => void;
}

const MODES: Array<{ id: HardwareMode; label: string }> = [
  { id: 'TAPE', label: 'tape' },
  { id: 'EQ', label: 'eq' },
  { id: 'DYN', label: 'dyn' },
  { id: 'FX', label: 'fx' },
  { id: 'CONV', label: 'conv' },
  { id: 'MEMO', label: 'memo' },
];

export const ModeKeyStrip: React.FC<ModeKeyStripProps> = ({
  mode,
  bypassed,
  fineMode,
  onSelectMode,
  onToggleBypass,
  onToggleFine,
}) => {
  return (
    <nav className="vm7-mode-strip" aria-label="Hardware Mode Keys">
      {MODES.map((m) => (
        <div key={m.id} className="vm7-key-cell">
          <span className={`vm7-key-pip ${mode === m.id ? 'on-orange' : ''}`} />
          <button
            type="button"
            className={`vm7-mech-key ${mode === m.id ? 'active' : ''}`}
            onPointerDown={() => mechSfx.playKeyDown('mode')}
            onClick={() => onSelectMode(m.id)}
            aria-pressed={mode === m.id}
          >
            {m.label}
          </button>
        </div>
      ))}

      <div className="vm7-key-cell">
        <span className={`vm7-key-pip ${bypassed ? 'on-amber' : ''}`} />
        <button
          type="button"
          className={`vm7-mech-key ${bypassed ? 'active' : ''}`}
          onPointerDown={() => mechSfx.playKeyDown('normal')}
          onClick={onToggleBypass}
          aria-pressed={bypassed}
          title="A/B DSP Bypass (Shortcut: B)"
        >
          byp
        </button>
      </div>

      <div className="vm7-key-cell">
        <span className={`vm7-key-pip ${fineMode ? 'on-green' : ''}`} />
        <button
          type="button"
          className={`vm7-mech-key ${fineMode ? 'active' : ''}`}
          onPointerDown={() => mechSfx.playKeyDown('normal')}
          onClick={onToggleFine}
          aria-pressed={fineMode}
          title="0.1x Fine Encoder Sensitivity"
        >
          fine
        </button>
      </div>
    </nav>
  );
};
