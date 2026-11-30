# Oxford iSolution — Apple Books × Liquid Glass Edition (`iSol`)

Native iOS / iPadOS 26+ Apple Books-inspired **Liquid Glass** client for [Oxford iSolution](https://isolution.oupchina.com.hk/), packaged as an unsigned `.ipa` ready for **LiveContainer**.

## Install with LiveContainer

1. Download [`ISolutionGlass.ipa`](./ISolutionGlass.ipa) to your iPhone or iPad (iOS / iPadOS 26+).
2. Open **LiveContainer** and import `ISolutionGlass.ipa`.
3. Launch **iSolution** and sign in with your Oxford iSolution account (session cookies persist automatically).

## v2.0 Highlights (Apple Books × Liquid Glass)

- **100% Native Liquid Glass UI**: Native SwiftUI Liquid Glass screens for Login (with Keychain AutoFill), Bookshelf (with Continue Reading card, authenticated covers, subject/grade pills, and live search), Chapters, and Sections.
- **Zero-Lag 120Hz Pinch Zoom**: Overrides web viewport limits for native GPU pinch-to-zoom (100%–400%), double-tap zoom, and 2-finger pan/zoom while drawing with 1 finger or Apple Pencil.
- **iPad Default Two-Page Spread**: Automatically opens textbooks in two-page spread mode on iPad and refits viewport on rotation.
- **Always-Visible Side Page-Turn Buttons + 3D Paper Curl**: Left `<` and Right `>` Liquid Glass buttons stay accessible at screen edges even when top/bottom HUDs are hidden, paired with 3D center-spine spread / single-page paper flip animations and swipe-to-turn gestures.
- **Apple Books `aA` Appearance Sheet**: Brightness dimmer, 4 paper comfort themes (Original, Warm Paper, Low Light, Smart Dark), page-turn style selector, and layout controls.

## Rebuild from Source

Requires Xcode 26+ (iOS 26+ SDK) on macOS:

```zsh
./scripts/build_ipa.sh
```

The unsigned IPA will be generated at `build/ISolutionGlass.ipa`.
