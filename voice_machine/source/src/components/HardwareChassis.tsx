import React, { useRef } from 'react';
import { ChassisFinish } from '../types/audio';
import { mechSfx } from '../audio/mechSfx';
import { DotMatrixLed } from './DotMatrixLed';

interface HardwareChassisProps {
  finish: ChassisFinish;
  sfxEnabled: boolean;
  isPlaying: boolean;
  isRecording: boolean;
  fftBins: Uint8Array;
  peakL: number;
  peakR: number;
  clipped: boolean;
  ledFlashText: string | null;
  onSelectFinish: (f: ChassisFinish) => void;
  onToggleSfx: () => void;
  onImportFiles: (files: FileList | File[]) => void;
  children: React.ReactNode;
}

export const HardwareChassis: React.FC<HardwareChassisProps> = ({
  finish,
  sfxEnabled,
  isPlaying,
  isRecording,
  fftBins,
  peakL,
  peakR,
  clipped,
  ledFlashText,
  onSelectFinish,
  onToggleSfx,
  onImportFiles,
  children,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="vm7-stage" onDragOver={handleDragOver} onDrop={handleDrop}>
      {/* Desktop Field System Product Swatches (matching teenage.engineering/products/field-system) */}
      <div className="vm7-studio-controls">
        <button
          type="button"
          className={`vm7-studio-link ${sfxEnabled ? 'active' : ''}`}
          onClick={() => {
            onToggleSfx();
            if (!sfxEnabled) {
              mechSfx.setEnabled(true);
              mechSfx.playKeyDown('normal');
            }
          }}
        >
          sfx:{sfxEnabled ? 'on' : 'off'}
        </button>
        <button
          type="button"
          className="vm7-studio-link"
          onClick={() => {
            mechSfx.playKeyDown('normal');
            fileInputRef.current?.click();
          }}
        >
          + import
        </button>
        <div className="vm7-swatch-pair" role="group" aria-label="Chassis Anodized Finish">
          <button
            type="button"
            className={`vm7-swatch black ${finish === 'carbon' ? 'active' : ''}`}
            onClick={() => {
              mechSfx.playKeyDown('normal');
              onSelectFinish('carbon');
            }}
            aria-label="Matte Black Anodized Aluminum"
            title="Matte Black Edition"
          />
          <button
            type="button"
            className={`vm7-swatch silver ${finish === 'silver' ? 'active' : ''}`}
            onClick={() => {
              mechSfx.playKeyDown('normal');
              onSelectFinish('silver');
            }}
            aria-label="Natural Anodized Aluminum"
            title="Natural Aluminum Edition"
          />
        </div>
      </div>

      <div className="vm7-chassis-wrap">
        <main className="vm7-chassis" data-finish={finish} aria-label="VM-7 Field Voice Machine">
          {/* Top-edge protruding 3.5mm machined jack collars */}
          <div className="vm7-top-jacks" aria-hidden="true">
            <span className="vm7-top-jack-collar" />
            <span className="vm7-top-jack-collar" />
            <span className="vm7-top-jack-collar" />
          </div>

          {/* Clean TP-7 Top Face Header + Nothing-style Monochrome Dot-Matrix LED */}
          <header className="vm7-top-header">
            <div className="vm7-model-mark">
              <span className="vm7-model-text">VM–7</span>
              <div className="vm7-mic-pinholes" aria-hidden="true">
                <span className="vm7-pinhole" />
                <span className="vm7-pinhole" />
              </div>
            </div>

            <DotMatrixLed
              fftBins={fftBins}
              peakL={peakL}
              peakR={peakR}
              isPlaying={isPlaying}
              isRecording={isRecording}
              clipped={clipped}
              flashText={ledFlashText}
            />

            <div className="vm7-header-right">
              <button
                type="button"
                className={`vm7-etch-btn ${sfxEnabled ? 'active' : ''}`}
                onClick={() => {
                  onToggleSfx();
                  if (!sfxEnabled) {
                    mechSfx.setEnabled(true);
                    mechSfx.playKeyDown('normal');
                  }
                }}
                title="Toggle Hardware Click SFX"
              >
                sfx
              </button>
              <button
                type="button"
                className="vm7-etch-btn"
                onClick={() => {
                  mechSfx.playKeyDown('normal');
                  onSelectFinish(finish === 'silver' ? 'carbon' : 'silver');
                }}
                title="Toggle Natural Silver / Matte Black"
              >
                ◐
              </button>
              <button
                type="button"
                className="vm7-m-badge"
                onClick={() => {
                  mechSfx.playKeyDown('orange');
                  fileInputRef.current?.click();
                }}
                title="Import Audio File (WAV, MP3, M4A, FLAC, OGG)"
                aria-label="Import Audio File"
              >
                M
              </button>
            </div>
          </header>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.wav,.mp3,.m4a,.aac,.flac,.ogg,.webm,.aiff"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          {children}
        </main>
      </div>
    </div>
  );
};
