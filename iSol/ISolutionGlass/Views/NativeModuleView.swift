import SwiftUI

struct NativeModuleView: View {
    @Bindable var controller: WebViewController
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var isUnitsScreen: Bool {
        controller.state.screen == .units
    }

    private var isShowingWebResourceTab: Bool {
        isUnitsScreen && controller.state.module.activeTab != "content"
    }

    var body: some View {
        ZStack(alignment: .top) {
            if !isShowingWebResourceTab {
                Color(.systemGroupedBackground)
                    .ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        Spacer(minLength: 62)

                        heroHeader

                        if isUnitsScreen {
                            unitTabsBar
                            sectionsContent
                        } else {
                            chaptersContent
                        }
                    }
                    .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                    .padding(.bottom, 36)
                }
                .scrollIndicators(.hidden)
            } else {
                // Resource / My Resource tabs let the live WebView remain visible below the floating Liquid Glass header
                VStack {
                    unitTabsBar
                        .padding(.horizontal, 16)
                        .padding(.top, 64)
                    Spacer()
                }
                .allowsHitTesting(true)
            }

            topGlassBar
        }
    }

    private var topGlassBar: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(spacing: 10) {
                Button {
                    controller.clickModule("back")
                } label: {
                    Image(systemName: "chevron.left")
                        .font(.body.weight(.semibold))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("返回")

                VStack(spacing: 1) {
                    Text(headerTitle)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    if !controller.state.module.subjectTitle.isEmpty {
                        Text(controller.state.module.subjectTitle)
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .glassEffect(.regular, in: .capsule)

                Spacer(minLength: 4)

                if isUnitsScreen && controller.state.module.hasGotoPage {
                    Button {
                        controller.gotoPageInput = ""
                        controller.showGotoPagePrompt = true
                    } label: {
                        Image(systemName: "arrow.right.doc.on.clipboard")
                            .font(.body.weight(.medium))
                            .frame(width: 22, height: 22)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("跳轉頁碼")
                }

                Button {
                    controller.clickModule("home")
                } label: {
                    Image(systemName: "house")
                        .font(.body.weight(.medium))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("返回書架")

                Menu {
                    Button {
                        controller.showRawWebView = true
                    } label: {
                        Label("切換至網頁檢視", systemImage: "macwindow")
                    }

                    Button {
                        controller.showSettingsSheet = true
                    } label: {
                        Label("外觀與閱讀設定", systemImage: "gearshape")
                    }
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.body.weight(.semibold))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("更多")
            }
            .padding(.horizontal, sizeClass == .regular ? 24 : 14)
            .padding(.top, 6)
        }
    }

    private var heroHeader: some View {
        HStack(spacing: 16) {
            let heroURL = isUnitsScreen && !controller.state.module.bannerURL.isEmpty
                ? controller.state.module.bannerURL
                : controller.selectedBookCoverURL

            AuthenticatedCoverImage(urlString: heroURL, contentMode: .fill) {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(Color.accentColor.opacity(0.18))
                    .overlay(
                        Image(systemName: "book.fill")
                            .font(.title2)
                            .foregroundStyle(Color.accentColor)
                    )
            }
            .frame(width: isUnitsScreen ? 96 : 72, height: isUnitsScreen ? 72 : 98)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .shadow(color: .black.opacity(0.16), radius: 8, y: 4)

            VStack(alignment: .leading, spacing: 4) {
                if !controller.state.module.subjectTitle.isEmpty {
                    Text(controller.state.module.subjectTitle)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.accentColor)
                }
                Text(headerTitle)
                    .font(.title3.bold())
                    .foregroundStyle(.primary)
                    .lineLimit(2)
                Text(isUnitsScreen ? "選擇小節直接開啟閱讀" : "選擇章節瀏覽內容")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            Spacer()
        }
        .padding(16)
        .glassEffect(.regular, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }

    private var unitTabsBar: some View {
        GlassEffectContainer(spacing: 8) {
            HStack(spacing: 8) {
                tabButton(title: "目錄", target: "content", icon: "list.bullet.indent")
                tabButton(title: "預設資源", target: "resource", icon: "folder")
                tabButton(title: "我的資源", target: "my-resource", icon: "tray.full")

                Spacer()

                if isUnitsScreen && controller.state.module.hasGotoPage && !isShowingWebResourceTab {
                    Button {
                        controller.gotoPageInput = ""
                        controller.showGotoPagePrompt = true
                    } label: {
                        Label("跳頁", systemImage: "number")
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                    }
                    .buttonStyle(.glass)
                }
            }
        }
    }

    private func tabButton(title: String, target: String, icon: String) -> some View {
        let isSelected = controller.state.module.activeTab == target
        return Button {
            controller.selectUnitTab(target)
        } label: {
            Label(title, systemImage: icon)
                .font(.subheadline.weight(isSelected ? .semibold : .medium))
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
        }
        .buttonStyle(.plain)
        .glassEffect(
            isSelected ? .regular.tint(.accentColor).interactive() : .regular.interactive(),
            in: .capsule
        )
    }

    private var chaptersContent: some View {
        LazyVStack(spacing: 10) {
            if controller.state.module.chapters.isEmpty {
                loadingPlaceholder(text: "正在載入章節目錄…")
            } else {
                ForEach(Array(controller.state.module.chapters.enumerated()), id: \.element.id) { index, chapter in
                    Button {
                        controller.openChapter(chapter)
                    } label: {
                        HStack(spacing: 14) {
                            Text("\(index + 1)")
                                .font(.caption.weight(.bold))
                                .monospacedDigit()
                                .foregroundStyle(Color.accentColor)
                                .frame(width: 30, height: 30)
                                .background(Color.accentColor.opacity(0.14), in: Circle())

                            Text(chapter.title)
                                .font(.body.weight(.medium))
                                .foregroundStyle(.primary)
                                .multilineTextAlignment(.leading)

                            Spacer()

                            if chapter.isDiagnostic {
                                Text("診斷")
                                    .font(.caption2.weight(.semibold))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 3)
                                    .background(.orange.opacity(0.16), in: Capsule())
                                    .foregroundStyle(.orange)
                            }

                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(.tertiary)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 14)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 18, style: .continuous)
                                .strokeBorder(.white.opacity(0.25), lineWidth: 0.6)
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private var sectionsContent: some View {
        LazyVStack(spacing: 10) {
            if controller.state.module.sections.isEmpty {
                loadingPlaceholder(text: "正在載入單元內容…")
            } else {
                ForEach(controller.state.module.sections) { section in
                    Button {
                        controller.openSection(section)
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "doc.text")
                                .font(.body.weight(.medium))
                                .foregroundStyle(Color.accentColor)
                                .frame(width: 28)

                            Text(section.title)
                                .font(.body.weight(.medium))
                                .foregroundStyle(.primary)
                                .multilineTextAlignment(.leading)

                            Spacer()

                            if !section.pageNo.isEmpty {
                                Text("p.\(section.pageNo)")
                                    .font(.caption.weight(.semibold))
                                    .monospacedDigit()
                                    .foregroundStyle(.secondary)
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 4)
                                    .background(Color.primary.opacity(0.07), in: Capsule())
                            }

                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(.tertiary)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 14)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 18, style: .continuous)
                                .strokeBorder(.white.opacity(0.25), lineWidth: 0.6)
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private func loadingPlaceholder(text: String) -> some View {
        HStack(spacing: 10) {
            ProgressView()
            Text(text)
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 48)
    }

    private var headerTitle: String {
        let mod = controller.state.module
        if isUnitsScreen && !mod.unitTitle.isEmpty {
            return mod.unitTitle
        }
        if !mod.bookTitle.isEmpty {
            return mod.bookTitle
        }
        if !controller.selectedBookTitle.isEmpty {
            return controller.selectedBookTitle
        }
        return isUnitsScreen ? "單元內容" : "課本目錄"
    }
}
