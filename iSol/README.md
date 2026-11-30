# Oxford iSolution — Apple Books × Liquid Glass Edition (`iSol`)

Native iOS / iPadOS 26+ Apple Books-inspired **Liquid Glass** client for [Oxford iSolution](https://isolution.oupchina.com.hk/), packaged as an unsigned `.ipa` ready for **LiveContainer**.

## Install with LiveContainer

1. Download [`ISolutionGlass-v2.1.0.ipa`](./ISolutionGlass-v2.1.0.ipa) directly on your iPhone or iPad (iOS / iPadOS 26+).
2. Open **LiveContainer** and import `ISolutionGlass-v2.1.0.ipa`.
3. Launch **iSolution** and sign in with your Oxford iSolution account (session cookies persist automatically).

## v2.1.0 Highlights

- **Exact Fit-to-Screen Reader Scaling**: Mathematically scales single-page and two-page spreads to fill the viewport cleanly with zero right-edge clipping or stale offsets.
- **Orientation-Aware Spreads**: Automatically displays **2 pages in landscape** and **1 page in portrait** (configurable in `aA` Appearance).
- **No Accidental Swipe Turns**: Removed swipe-to-turn so panning and zooming stay smooth; page turning uses the always-visible Liquid Glass `<` / `>` edge buttons with optional 3D paper curl animation.
- **Zero-Flash Native Transitions**: Native Liquid Glass loading curtain hides intermediate web UI until the destination screen and page images are ready.
- **100% Native Liquid Glass UI**: Native SwiftUI Liquid Glass Login (Keychain AutoFill), Apple Books-style Bookshelf (Continue Reading, authenticated covers, subject/grade filters, live search), Chapters, and Sections.
- **120Hz Pinch Zoom & Apple Pencil Markup**: Native GPU pinch-to-zoom (100%–400%), double-tap zoom, and 2-finger pan/zoom when drawing.

## Rebuild from Source

Requires Xcode 26+ (iOS 26+ SDK) on macOS:

```zsh
./scripts/build_ipa.sh
```

The versioned unsigned IPA will be generated at `build/ISolutionGlass-v2.1.0.ipa`.
