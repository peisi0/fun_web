import React, { useEffect, useRef } from 'react';

interface DotMatrixTimecodeProps {
  seconds: number;
}

// 4x6 monochrome circular dot-matrix bitmap digits (strictly B&W large-pixel Nothing aesthetic)
const DIGITS_4X6: Record<string, string[]> = {
  '0': ['0110', '1001', '1001', '1001', '1001', '0110'],
  '1': ['0010', '0110', '0010', '0010', '0010', '0111'],
  '2': ['0110', '1001', '0010', '0100', '1000', '1111'],
  '3': ['1110', '0001', '0110', '0001', '0001', '1110'],
  '4': ['0010', '0110', '1010', '1111', '0010', '0010'],
  '5': ['1111', '1000', '1110', '0001', '0001', '1110'],
  '6': ['0110', '1000', '1110', '1001', '1001', '0110'],
  '7': ['1111', '0001', '0010', '0100', '0100', '0100'],
  '8': ['0110', '1001', '0110', '1001', '1001', '0110'],
  '9': ['0110', '1001', '0111', '0001', '0001', '0110'],
  ':': ['00', '11', '00', '00', '11', '00'],
  '.': ['00', '00', '00', '00', '11', '11'],
};

function formatMatrixTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.min(99, Math.floor(s / 60));
  const secs = Math.floor(s % 60);
  const hundredths = Math.floor((s - Math.floor(s)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export const DotMatrixTimecode: React.FC<DotMatrixTimecodeProps> = ({ seconds }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const text = formatMatrixTime(seconds); // e.g. "00:01.12" -> 6*4 + 2*2 + 7*1 = 35 cols

    const totalCols = 35;
    const totalRows = 6;
    const pitch = 2.4;
    const cw = Math.ceil(totalCols * pitch) + 2;
    const ch = Math.ceil(totalRows * pitch) + 2;
    const dpr = Math.min(3, window.devicePixelRatio || 1);

    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cw, ch);

    let colOffset = 0;
    const radius = 0.88;

    for (let i = 0; i < text.length; i++) {
      const chKey = text[i];
      const glyph = DIGITS_4X6[chKey] ?? DIGITS_4X6['0'];
      const gCols = glyph[0].length;

      for (let r = 0; r < totalRows; r++) {
        for (let c = 0; c < gCols; c++) {
          const lit = glyph[r][c] === '1';
          const cx = 1 + (colOffset + c + 0.5) * pitch;
          const cy = 1 + (r + 0.5) * pitch;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fillStyle = lit ? '#F5F6F8' : '#14161B';
          ctx.fill();
        }
      }
      colOffset += gCols + 1;
    }

    ctx.restore();
  }, [seconds]);

  return (
    <canvas
      ref={canvasRef}
      className="vm7-dot-timecode"
      aria-label={formatMatrixTime(seconds)}
    />
  );
};
