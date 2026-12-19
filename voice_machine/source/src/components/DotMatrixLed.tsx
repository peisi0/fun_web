import React, { useEffect, useRef } from 'react';

interface DotMatrixLedProps {
  fftBins: Uint8Array;
  peakL: number;
  peakR: number;
  isPlaying: boolean;
  isRecording: boolean;
  clipped: boolean;
  flashText: string | null;
}

// Crisp 3x5 monochrome dot-matrix glyph font (each row is a 3-bit string)
const GLYPHS_3X5: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['111', '100', '101', '101', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '111', '101', '101'],
  N: ['111', '101', '101', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['111', '101', '111', '100', '100'],
  Q: ['111', '101', '101', '111', '001'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['101', '101', '111', '111', '101'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '-': ['000', '000', '111', '000', '000'],
  '+': ['000', '010', '111', '010', '000'],
  '.': ['000', '000', '000', '000', '010'],
  ':': ['000', '010', '000', '010', '000'],
  '/': ['001', '001', '010', '100', '100'],
  '%': ['101', '001', '010', '100', '101'],
  '<': ['001', '010', '100', '010', '001'],
  '>': ['100', '010', '001', '010', '100'],
  ' ': ['000', '000', '000', '000', '000'],
};

const COLS = 25;
const ROWS = 5;

function writeCenteredText(grid: Float32Array, text: string) {
  const clean = text.toUpperCase().replace(/[^0-9A-Z\-+.:/%<> ]/g, '').slice(0, 6);
  const charCount = clean.length;
  if (charCount === 0) return;

  const totalW = charCount * 3 + Math.max(0, charCount - 1);
  const startX = Math.floor((COLS - totalW) / 2);

  for (let i = 0; i < charCount; i++) {
    const ch = clean[i];
    const glyph = GLYPHS_3X5[ch] ?? GLYPHS_3X5[' '];
    const gx = startX + i * 4;
    for (let r = 0; r < ROWS; r++) {
      const rowStr = glyph[r];
      for (let c = 0; c < 3; c++) {
        const px = gx + c;
        if (px >= 0 && px < COLS && rowStr[c] === '1') {
          grid[r * COLS + px] = 1.0;
        }
      }
    }
  }
}

export const DotMatrixLed: React.FC<DotMatrixLedProps> = ({
  fftBins,
  peakL,
  peakR,
  isPlaying,
  isRecording,
  clipped,
  flashText,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({ fftBins, peakL, peakR, isPlaying, isRecording, clipped, flashText });
  propsRef.current = { fftBins, peakL, peakR, isPlaying, isRecording, clipped, flashText };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    const grid = new Float32Array(COLS * ROWS);

    const draw = (now: number) => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const cw = 124;
      const ch = 24;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { fftBins: fft, peakL: pL, peakR: pR, isPlaying: playing, isRecording: rec, clipped: clp, flashText: flash } =
        propsRef.current;

      grid.fill(0);

      if (flash && flash.trim().length > 0) {
        writeCenteredText(grid, flash);
      } else if (clp && Math.floor(now / 320) % 2 === 0) {
        writeCenteredText(grid, 'CLIP');
      } else if (playing || rec) {
        // Left status icon (3 cols): blinking dot-matrix ● for REC or ▶ for PLAY
        const blinkOn = !rec || Math.floor(now / 420) % 2 === 0;
        if (blinkOn) {
          if (rec) {
            // 3x3 circular dot-matrix record pip
            grid[1 * COLS + 1] = 1;
            grid[2 * COLS + 0] = 1;
            grid[2 * COLS + 1] = 1;
            grid[2 * COLS + 2] = 1;
            grid[3 * COLS + 1] = 1;
          } else {
            // Crisp dot-matrix play arrow ▶
            grid[0 * COLS + 0] = 1;
            grid[1 * COLS + 0] = 1;
            grid[1 * COLS + 1] = 1;
            grid[2 * COLS + 0] = 1;
            grid[2 * COLS + 1] = 1;
            grid[2 * COLS + 2] = 1;
            grid[3 * COLS + 0] = 1;
            grid[3 * COLS + 1] = 1;
            grid[4 * COLS + 0] = 1;
          }
        }

        // Right 20 cols: monochrome large-pixel bouncing 10-band equalizer (every 2 cols)
        const levelFallback = Math.max(pL, pR);
        for (let b = 0; b < 10; b++) {
          const binIdx = Math.min(fft.length - 1, Math.floor(Math.pow(b / 9, 1.5) * (fft.length * 0.65)) + 1);
          const norm = Math.max(
            (fft[binIdx] || 0) / 255,
            levelFallback * (0.45 + 0.35 * Math.sin(now * 0.008 + b * 0.9))
          );
          const height = Math.max(norm > 0.04 ? 1 : 0, Math.min(ROWS, Math.round(norm * ROWS)));
          const x = 5 + b * 2;
          for (let h = 0; h < height; h++) {
            const r = ROWS - 1 - h;
            grid[r * COLS + x] = h === height - 1 ? 1.0 : 0.78;
          }
        }
      } else {
        // Idle: crisp Nothing-style monochrome VM-7 + slow breathing corner pixel
        writeCenteredText(grid, 'VM-7');
        const breath = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(now * 0.0032));
        grid[2 * COLS + 23] = breath;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#050608';
      ctx.fillRect(0, 0, cw, ch);

      const pitchX = (cw - 6) / COLS;
      const pitchY = (ch - 4) / ROWS;
      const radius = 1.62;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = grid[r * COLS + c];
          const cx = 3 + pitchX * (c + 0.5);
          const cy = 2 + pitchY * (r + 0.5);

          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          if (v > 0.05) {
            ctx.shadowColor = `rgba(255, 255, 255, ${0.55 * v})`;
            ctx.shadowBlur = 3.5;
            const alpha = Math.min(1, 0.25 + 0.75 * v);
            ctx.fillStyle = `rgba(246, 247, 250, ${alpha})`;
          } else {
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#181A20';
          }
          ctx.fill();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="vm7-dot-matrix-well" title="Monochrome Dot-Matrix Status Display">
      <canvas ref={canvasRef} className="vm7-dot-matrix-canvas" />
    </div>
  );
};
