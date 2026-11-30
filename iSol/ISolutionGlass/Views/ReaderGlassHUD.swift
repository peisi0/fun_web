import SwiftUI

struct ReaderGlassHUD: View {
    @Bindable var controller: WebViewController
    @Namespace private var dockNamespace
    @State private var showClearAllConfirm = false
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        ZStack {
            // Always-visible ergonomic left & right Liquid Glass page-turn controls
            edgePageTurnButtons

            if controller.isReaderHUDVisible {
                VStack {
                    topBar
                    Spacer()
                    bottomDock
                }
                .transition(.opacity.combined(with: .scale(scale: 0.98)))
            }
        }
        .animation(.spring(response: 0.30, dampingFraction: 0.86), value: controller.isReaderHUDVisible)
        .animation(.spring(response: 0.30, dampingFraction: 0.84), value: controller.isMarkupExpanded)
        .confirmationDialog(
            "清除本頁所有標記？",
            isPresented: $showClearAllConfirm,
            titleVisibility: .visible
        ) {
            Button("全部清除", role: .destructive) {
                controller.readerAction("deleteall")
            }
            Button("取消", role: .cancel) {}
        } message: {
            Text("此動作會刪除目前頁面的畫筆與螢光筆註記。")
        }
    }

    private var edgePageTurnButtons: some View {
        let isMinimal = controller.settings.edgeButtonStyle == .minimal
        let isZoomedIn = controller.currentZoomScale > 1.15
        let restingOpacity: Double = isZoomedIn ? 0.35 : (isMinimal && !controller.isReaderHUDVisible ? 0.58 : 1.0)
        let buttonDiameter: CGFloat = (sizeClass == .regular) ? 46 : 40

        return VStack {
            Spacer()
            HStack {
                if controller.state.reader.hasPrev {
                    Button {
                        controller.turnPage(.previous)
                    } label: {
                        Image(systemName: "chevron.left")
                            .font(.system(size: sizeClass == .regular ? 19 : 17, weight: .semibold))
                            .frame(width: buttonDiameter, height: buttonDiameter)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(
                        controller.isReaderHUDVisible ? .regular.interactive() : .clear.interactive(),
                        in: .circle
                    )
                    .opacity(restingOpacity)
                    .accessibilityLabel("上一頁")
                }

                Spacer()

                if controller.state.reader.hasNext {
                    Button {
                        controller.turnPage(.next)
                    } label: {
                        Image(systemName: "chevron.right")
                            .font(.system(size: sizeClass == .regular ? 19 : 17, weight: .semibold))
                            .frame(width: buttonDiameter, height: buttonDiameter)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(
                        controller.isReaderHUDVisible ? .regular.interactive() : .clear.interactive(),
                        in: .circle
                    )
                    .opacity(restingOpacity)
                    .accessibilityLabel("下一頁")
                }
            }
            .padding(.horizontal, sizeClass == .regular ? 18 : 10)
            Spacer()
                .frame(height: controller.isReaderHUDVisible ? 88 : 42)
        }
    }

    private var topBar: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(spacing: 8) {
                HStack(spacing: 6) {
                    Button {
                        controller.exitReaderToModule()
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "chevron.left")
                                .font(.subheadline.weight(.semibold))
                            Text("目錄")
                                .font(.subheadline.weight(.medium))
                        }
                        .padding(.horizontal, 6)
                        .padding(.vertical, 4)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("返回目錄")

                    if !controller.selectedBookTitle.isEmpty {
                        Divider()
                            .frame(height: 15)
                        Text(controller.selectedBookTitle)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .frame(maxWidth: sizeClass == .regular ? 220 : 100)
                    }
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .glassEffect(.regular.interactive(), in: .capsule)

                Spacer(minLength: 4)

                HStack(spacing: 8) {
                    Button {
                        controller.readerAction("toc")
                    } label: {
                        Image(systemName: "list.bullet.indent")
                            .font(.body.weight(.medium))
                            .frame(width: 22, height: 22)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("目錄")

                    if controller.state.reader.hasLanguageButton {
                        Button {
                            controller.readerAction("toggleLanguage")
                        } label: {
                            Text(compactLanguageLabel)
                                .font(.caption.weight(.bold))
                                .padding(.horizontal, 4)
                                .frame(minWidth: 22, minHeight: 22)
                        }
                        .buttonStyle(.glass)
                        .accessibilityLabel("切換語言版本")
                    }

                    Button {
                        withAnimation {
                            controller.isMarkupExpanded.toggle()
                        }
                    } label: {
                        Image(systemName: "pencil.tip.crop.circle")
                            .font(.body.weight(.medium))
                            .frame(width: 22, height: 22)
                    }
                    .buttonStyle(.plain)
                    .padding(8)
                    .glassEffect(
                        (controller.isMarkupExpanded || controller.state.reader.parsedTool != .pointer)
                            ? .regular.tint(.accentColor).interactive()
                            : .regular.interactive(),
                        in: .circle
                    )
                    .accessibilityLabel("標記工具")

                    Button {
                        controller.showAppearanceSheet = true
                    } label: {
                        Text("aA")
                            .font(.subheadline.weight(.semibold))
                            .frame(width: 24, height: 22)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("外觀與閱讀設定")
                }
            }
            .padding(.horizontal, sizeClass == .regular ? 20 : 12)
            .padding(.top, 6)
        }
    }

    private var bottomDock: some View {
        GlassEffectContainer(spacing: 12) {
            if controller.isMarkupExpanded {
                markupPalette
                    .glassEffectID("dock", in: dockNamespace)
                    .padding(.horizontal, sizeClass == .regular ? 24 : 12)
                    .padding(.bottom, 10)
            } else {
                readerStatusPill
                    .glassEffectID("dock", in: dockNamespace)
                    .padding(.horizontal, sizeClass == .regular ? 24 : 12)
                    .padding(.bottom, 10)
            }
        }
    }

    private var readerStatusPill: some View {
        HStack(spacing: 8) {
            Text(pageBadgeText)
                .font(.subheadline.weight(.semibold))
                .monospacedDigit()
                .padding(.horizontal, 10)

            Divider()
                .frame(height: 16)

            Button {
                if controller.currentZoomScale > 1.05 {
                    controller.resetNativeZoom(animated: true)
                } else {
                    controller.fitReaderViewport()
                }
            } label: {
                HStack(spacing: 4) {
                    Image(systemName: controller.currentZoomScale > 1.05 ? "arrow.down.right.and.arrow.up.left" : "magnifyingglass")
                        .font(.caption.weight(.semibold))
                    Text("\(Int((controller.currentZoomScale * 100).rounded()))%")
                        .font(.caption.weight(.semibold))
                        .monospacedDigit()
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("縮放比例，點按重設")

            Divider()
                .frame(height: 16)

            Button {
                controller.setSpreadMode(!controller.state.reader.isSpread)
            } label: {
                Image(systemName: controller.state.reader.isSpread ? "book.pages" : "doc")
                    .font(.subheadline.weight(.medium))
                    .frame(width: 30, height: 30)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(controller.state.reader.isSpread ? "切換為單頁" : "切換為雙頁")

            Menu {
                Button {
                    controller.readerAction("fitWidth")
                } label: {
                    Label("重新置中適配頁面", systemImage: "arrow.left.and.right.square")
                }

                Button {
                    controller.readerAction("notepad")
                } label: {
                    Label("記事本", systemImage: "note.text.badge.plus")
                }

                Button {
                    controller.readerAction("viewOptions")
                } label: {
                    Label("顯示／隱藏頁面元素", systemImage: "eye.slash")
                }

                Button {
                    controller.readerAction("otherTools")
                } label: {
                    Label("其他教學工具", systemImage: "wrench.and.screwdriver")
                }

                Button {
                    controller.readerAction("mdm")
                } label: {
                    Label("MDM 管理", systemImage: "square.stack.3d.up")
                }

                Divider()

                Button {
                    controller.showRawWebView = true
                } label: {
                    Label("暫時顯示網頁原始介面", systemImage: "macwindow")
                }

                Button {
                    controller.showSettingsSheet = true
                } label: {
                    Label("全部系統設定", systemImage: "gearshape")
                }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.subheadline.weight(.semibold))
                    .frame(width: 30, height: 30)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("更多工具")
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .glassEffect(.regular.interactive(), in: .capsule)
    }

    private var markupPalette: some View {
        HStack(spacing: 8) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(DrawingTool.allCases) { tool in
                        let isSelected = controller.state.reader.parsedTool == tool
                        Button {
                            controller.readerAction(tool.rawValue)
                        } label: {
                            Image(systemName: tool.systemImage)
                                .font(.subheadline.weight(.semibold))
                                .frame(width: 36, height: 36)
                        }
                        .buttonStyle(.plain)
                        .glassEffect(
                            isSelected ? .regular.tint(.accentColor).interactive() : .clear.interactive(),
                            in: .circle
                        )
                        .accessibilityLabel(tool.title)
                    }

                    Divider()
                        .frame(height: 20)
                        .padding(.horizontal, 2)

                    Button {
                        controller.readerAction("undo")
                    } label: {
                        Image(systemName: "arrow.uturn.backward")
                            .font(.subheadline.weight(.medium))
                            .frame(width: 34, height: 34)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("復原")

                    Button {
                        controller.readerAction("redo")
                    } label: {
                        Image(systemName: "arrow.uturn.forward")
                            .font(.subheadline.weight(.medium))
                            .frame(width: 34, height: 34)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("重做")

                    Button {
                        controller.readerAction("delete")
                    } label: {
                        Image(systemName: "eraser")
                            .font(.subheadline.weight(.medium))
                            .frame(width: 34, height: 34)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("刪除選取標記")

                    Button {
                        showClearAllConfirm = true
                    } label: {
                        Image(systemName: "trash")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.red)
                            .frame(width: 34, height: 34)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("全部清除")
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
            }
            .glassEffect(.regular.interactive(), in: .capsule)

            Button {
                withAnimation {
                    controller.isMarkupExpanded = false
                }
            } label: {
                Image(systemName: "checkmark")
                    .font(.body.weight(.semibold))
                    .frame(width: 26, height: 26)
            }
            .buttonStyle(.glassProminent)
            .tint(.accentColor)
            .accessibilityLabel("完成標記")
        }
    }

    private var pageBadgeText: String {
        let p = controller.state.reader.pageLabel
        return p.isEmpty ? "閱讀中" : "第 \(p) 頁"
    }

    private var compactLanguageLabel: String {
        let title = controller.state.reader.languageButtonTitle
        if title.contains("中") { return "中" }
        if title.lowercased().contains("eng") { return "En" }
        return title.isEmpty ? "語" : String(title.prefix(2))
    }
}
