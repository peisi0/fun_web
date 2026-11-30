import SwiftUI

struct ReaderGlassChrome: View {
    @Bindable var controller: WebViewController
    @Namespace private var dockNamespace
    @State private var showClearAllConfirm = false
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        ZStack {
            if controller.isFocusMode {
                focusRestorePill
                    .transition(.scale(scale: 0.88).combined(with: .opacity))
            } else {
                VStack {
                    topBar
                    Spacer()
                    bottomDock
                }
                .transition(.opacity.combined(with: .move(edge: .bottom)))
            }
        }
        .animation(.spring(response: 0.34, dampingFraction: 0.85), value: controller.isFocusMode)
        .animation(.spring(response: 0.32, dampingFraction: 0.84), value: controller.isMarkupExpanded)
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

    private var focusRestorePill: some View {
        VStack {
            HStack {
                Spacer()
                Button {
                    withAnimation {
                        controller.isFocusMode = false
                    }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "eye")
                            .font(.subheadline.weight(.semibold))
                        if !controller.state.reader.pageLabel.isEmpty {
                            Text("p.\(controller.state.reader.pageLabel)")
                                .font(.caption.weight(.semibold))
                                .monospacedDigit()
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                }
                .buttonStyle(.glass)
                .padding(.trailing, 14)
                .padding(.top, 6)
                .accessibilityLabel("顯示控制列")
            }
            Spacer()
        }
    }

    private var topBar: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(spacing: 8) {
                HStack(spacing: 4) {
                    Button {
                        controller.readerAction("home")
                    } label: {
                        Image(systemName: "house")
                            .font(.body.weight(.medium))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("返回書架")

                    Divider()
                        .frame(height: 16)

                    Button {
                        controller.readerAction("toc")
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "list.bullet.indent")
                                .font(.subheadline.weight(.medium))
                            Text(pageBadgeText)
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                        }
                        .padding(.horizontal, 6)
                        .padding(.vertical, 4)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("目錄")
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .glassEffect(.regular.interactive(), in: .capsule)

                Spacer(minLength: 4)

                HStack(spacing: 8) {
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

                    if sizeClass == .regular {
                        Button {
                            controller.readerAction("toggleSpread")
                        } label: {
                            Image(systemName: controller.state.reader.isSpread ? "book.pages" : "doc")
                                .font(.body.weight(.medium))
                                .frame(width: 22, height: 22)
                        }
                        .buttonStyle(.glass)
                        .accessibilityLabel(controller.state.reader.isSpread ? "單頁顯示" : "雙頁顯示")

                        Button {
                            controller.readerAction("fitWidth")
                        } label: {
                            Image(systemName: "arrow.left.and.right.square")
                                .font(.body.weight(.medium))
                                .frame(width: 22, height: 22)
                        }
                        .buttonStyle(.glass)
                        .accessibilityLabel("符合頁寬")
                    }

                    Menu {
                        ForEach(ReadingTheme.allCases) { theme in
                            Button {
                                controller.settings.readingTheme = theme
                                controller.applySettings()
                            } label: {
                                Label {
                                    Text(theme.title)
                                } icon: {
                                    Image(systemName: controller.settings.readingTheme == theme ? "checkmark" : theme.systemImage)
                                }
                            }
                        }
                    } label: {
                        Image(systemName: controller.settings.readingTheme.systemImage)
                            .font(.body.weight(.medium))
                            .frame(width: 22, height: 22)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("閱讀主題")

                    Button {
                        withAnimation {
                            controller.isFocusMode = true
                        }
                    } label: {
                        Image(systemName: "viewfinder")
                            .font(.body.weight(.medium))
                            .frame(width: 22, height: 22)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("沉浸閱讀")

                    Menu {
                        if sizeClass != .regular {
                            Button {
                                controller.readerAction("toggleSpread")
                            } label: {
                                Label(
                                    controller.state.reader.isSpread ? "切換為單頁" : "切換為雙頁",
                                    systemImage: controller.state.reader.isSpread ? "doc" : "book.pages"
                                )
                            }

                            Button {
                                controller.readerAction("fitWidth")
                            } label: {
                                Label("符合螢幕寬度", systemImage: "arrow.left.and.right.square")
                            }
                        }

                        Button {
                            controller.readerAction("viewOptions")
                        } label: {
                            Label("顯示／隱藏頁面元素", systemImage: "eye.slash")
                        }

                        Button {
                            controller.readerAction("notepad")
                        } label: {
                            Label("記事本", systemImage: "note.text.badge.plus")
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
                            controller.settings.useNativeLiquidGlassChrome.toggle()
                            controller.applySettings()
                        } label: {
                            Label(
                                controller.settings.useNativeLiquidGlassChrome ? "顯示網頁原始工具列" : "僅顯示 Liquid Glass 工具列",
                                systemImage: "macwindow"
                            )
                        }

                        Button {
                            controller.showSettingsSheet = true
                        } label: {
                            Label("外觀與設定", systemImage: "gearshape")
                        }
                    } label: {
                        Image(systemName: "ellipsis")
                            .font(.body.weight(.semibold))
                            .frame(width: 22, height: 22)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("更多工具")
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 6)
        }
    }

    private var bottomDock: some View {
        GlassEffectContainer(spacing: 12) {
            if controller.isMarkupExpanded {
                markupPalette
                    .glassEffectID("markup", in: dockNamespace)
                    .padding(.horizontal, 14)
                    .padding(.bottom, 10)
            } else {
                HStack(spacing: 10) {
                    navigationPill
                        .glassEffectID("nav", in: dockNamespace)

                    Button {
                        withAnimation {
                            controller.isMarkupExpanded = true
                        }
                    } label: {
                        Image(systemName: "pencil.tip.crop.circle")
                            .font(.title3.weight(.medium))
                            .frame(width: 26, height: 26)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(.accentColor)
                    .glassEffectID("markup", in: dockNamespace)
                    .accessibilityLabel("標記工具")
                }
                .padding(.horizontal, 14)
                .padding(.bottom, 10)
            }
        }
    }

    private var navigationPill: some View {
        HStack(spacing: 6) {
            Button {
                controller.readerAction("prev")
            } label: {
                Image(systemName: "chevron.left")
                    .font(.body.weight(.semibold))
                    .frame(width: 34, height: 34)
            }
            .buttonStyle(.plain)
            .disabled(!controller.state.reader.hasPrev)
            .accessibilityLabel("上一頁")

            Divider()
                .frame(height: 18)

            Button {
                controller.readerAction("zoomOut")
            } label: {
                Image(systemName: "minus.magnifyingglass")
                    .font(.subheadline.weight(.medium))
                    .frame(width: 32, height: 32)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("縮小")

            Button {
                controller.readerAction("fitWidth")
            } label: {
                Text(controller.state.reader.zoomLabel)
                    .font(.caption.weight(.semibold))
                    .monospacedDigit()
                    .frame(minWidth: 44)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("縮放比例，點選符合寬度")

            Button {
                controller.readerAction("zoomIn")
            } label: {
                Image(systemName: "plus.magnifyingglass")
                    .font(.subheadline.weight(.medium))
                    .frame(width: 32, height: 32)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("放大")

            Divider()
                .frame(height: 18)

            Button {
                controller.readerAction("next")
            } label: {
                Image(systemName: "chevron.right")
                    .font(.body.weight(.semibold))
                    .frame(width: 34, height: 34)
            }
            .buttonStyle(.plain)
            .disabled(!controller.state.reader.hasNext)
            .accessibilityLabel("下一頁")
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
                Image(systemName: "xmark")
                    .font(.body.weight(.semibold))
                    .frame(width: 26, height: 26)
            }
            .buttonStyle(.glass)
            .accessibilityLabel("收合標記工具")
        }
    }

    private var pageBadgeText: String {
        let p = controller.state.reader.pageLabel
        return p.isEmpty ? "目錄" : "p.\(p)"
    }

    private var compactLanguageLabel: String {
        let title = controller.state.reader.languageButtonTitle
        if title.contains("中") { return "中" }
        if title.lowercased().contains("eng") { return "En" }
        return title.isEmpty ? "語" : String(title.prefix(2))
    }
}
