# Oxford iSolution — Apple Liquid Glass Edition (`iSol`)

Native iOS / iPadOS 26+ Apple Liquid Glass wrapper for [Oxford iSolution](https://isolution.oupchina.com.hk/), packaged as an unsigned `.ipa` ready for **LiveContainer**.

## Install with LiveContainer

1. Download [`ISolutionGlass.ipa`](./ISolutionGlass.ipa) to your iPhone or iPad (iOS / iPadOS 26+).
2. Open **LiveContainer** and import `ISolutionGlass.ipa`.
3. Launch **iSolution** and sign in with your Oxford iSolution account (session cookies persist automatically).

## Highlights

- **Native Liquid Glass Chrome**: Context-aware floating `GlassEffectContainer` controls for login, bookshelf, chapters/units, and e-book reader.
- **Bookshelf Enhancements**: Real-time local search bar, subject/grade filters, list/grid toggle, and account/activation shortcuts.
- **Distraction-Free Reader**: Hides overflowing legacy web toolbars by default, adds morphing bottom page/zoom/annotation dock, focus mode, and page-jump dialog.
- **Reading Comfort Themes**: Original, Warm Paper, Low Light, and Smart Dark.
- **In-App Resource Sheets**: External worksheets and PDFs open inside an authenticated secondary sheet with share support.

## Rebuild from Source

Requires Xcode 26+ (iOS 26+ SDK) on macOS:

```zsh
./scripts/build_ipa.sh
```

The unsigned IPA will be generated at `build/ISolutionGlass.ipa`.
