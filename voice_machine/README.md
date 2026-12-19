# VM–7 Voice Machine

Teenage Engineering **Field System** (`TP–7` × `OP–1 field` × `TX–6`) industrial hardware UI fused with **Nothing-style monochrome large-pixel dot-matrix LEDs** — built as a standalone single-file HTML voice memo workstation and a self-signable native iOS `.ipa`.

## Links
- **Live Web Demo (GitHub Pages):** [https://peisi0.github.io/fun_web/voice_machine/](https://peisi0.github.io/fun_web/voice_machine/)
- **iOS `.ipa` & Standalone HTML Release:** [https://github.com/peisi0/fun_web/releases/tag/vm7-v1.0.0](https://github.com/peisi0/fun_web/releases/tag/vm7-v1.0.0)

## Highlights
- **Industrial Hardware UI**: Natural Silver & Matte Black anodized finishes, protruding left T-arm varispeed/reverse rocker, TP–7 single-groove spun-aluminum platter with dark-chrome mirror hub, 1px-seam OP–1 Field CNC grid bay with 4 muted rotary encoders & 8 flush circular chiclet keys, edge-to-edge `● | ▶ | ■ | ┼┼` transport paddles, and bottom-right diamond-knurled master volume cylinder.
- **Nothing Monochrome Dot-Matrix LEDs**: Top recessed `25×5` pure B&W circular dot-matrix status bar (`VM-7` idle, live 10-band bouncing equalizer during playback/record, transient flash messages for mode/encoder/rocker/export) + `4×6` dot-matrix OLED timecode.
- **Surgical Audio DSP Engine**:
  - 32-bit float PCM recording with `80 Hz` wind-cut HPF & reverse mirror scrubbing.
  - 4-band parametric EQ + HPF/LPF + De-Esser + live **`SOLO` bandpass audition** & 6 voice EQ presets.
  - Studio compressor (with real-time GR meter & knee graph), hysteresis noise gate, 4× oversampled tape saturation, 4 procedural IR spaces (`BOOTH / ROOM / PLATE / HALL`), independent speed/pitch & varispeed link.
  - Waveform trimming (`IN/OUT`), fades, `CROP`, `NORM`, `DE-SIL`, `Cue` markers, 10-step `UNDO`, and IndexedDB persistence.
- **Multi-Format Transcoder**: `WAV` (16/24/32f), `AIFF` (16/24), `FLAC` (RFC 9639 lossless 16/24), `MP3` (128–320 kbps), `M4A (AAC)`, and `WEBM (Opus)`.
- **Native iOS Wrapper (`.ipa`)**: Built-in loopback `NWListener` HTTP server (W3C Secure Context for mic `getUserMedia`, `AudioWorklet` & persistent `IndexedDB`), `AVAudioSession` `.playAndRecord` (48 kHz), native **Taptic Engine** haptics (`vm7Haptic`), and native **iOS Share Sheet** file export (`vm7Export`).

## Build from Source
```bash
cd source
npm install
npm test        # 7/7 DSP & ffmpeg/ffprobe codec verification
npm run build   # Builds dist/index.html & voice-machine.html
npm run build:ipa  # Compiles unsigned arm64 VM-7-VoiceMachine.ipa (requires Xcode)
```

## Self-Signing the `.ipa`
Download `VM-7-VoiceMachine.ipa` from [Releases (`vm7-v1.0.0`)](https://github.com/peisi0/fun_web/releases/tag/vm7-v1.0.0) and install via **AltStore**, **Sideloadly**, **TrollStore**, **Feather**, or **ESign**.
