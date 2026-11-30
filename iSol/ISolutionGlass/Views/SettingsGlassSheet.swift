import SwiftUI

struct SettingsGlassSheet: View {
    @Bindable var controller: WebViewController
    @Environment(\.dismiss) private var dismiss
    @State private var showResetConfirm = false

    var body: some View {
        NavigationStack {
            List {
                Section("閱讀視覺主題") {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        ForEach(ReadingTheme.allCases) { theme in
                            themeCard(theme)
                        }
                    }
                    .padding(.vertical, 4)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 6, leading: 4, bottom: 6, trailing: 4))
                }

                Section("Liquid Glass 介面") {
                    Toggle(isOn: Binding(
                        get: { controller.settings.useNativeLiquidGlassChrome },
                        set: { newValue in
                            controller.settings.useNativeLiquidGlassChrome = newValue
                            controller.applySettings()
                        }
                    )) {
                        Label("啟用原生 Liquid Glass 控制列", systemImage: "sparkles")
                    }

                    Toggle(isOn: Binding(
                        get: { controller.settings.autoHideChromeOnPageTurn },
                        set: { controller.settings.autoHideChromeOnPageTurn = $0 }
                    )) {
                        Label("翻頁後自動進入沉浸模式", systemImage: "viewfinder")
                    }

                    Picker(selection: Binding(
                        get: { controller.settings.webContentMode },
                        set: { newValue in
                            controller.settings.webContentMode = newValue
                            controller.applySettings()
                            controller.reload()
                        }
                    )) {
                        ForEach(WebContentModePreference.allCases) { mode in
                            Text(mode.title).tag(mode)
                        }
                    } label: {
                        Label("網頁排版模式", systemImage: "macbook.and.ipad")
                    }
                }

                Section("頁面與帳號資料") {
                    Button {
                        controller.reload()
                        dismiss()
                    } label: {
                        Label("重新載入目前頁面", systemImage: "arrow.clockwise")
                    }

                    Button {
                        controller.clearCacheKeepingLogin()
                        dismiss()
                    } label: {
                        Label("清除網頁快取（保留登入）", systemImage: "broom")
                    }

                    Button(role: .destructive) {
                        showResetConfirm = true
                    } label: {
                        Label("清除所有 Cookie 並重新登入", systemImage: "trash")
                    }
                }

                Section("關於") {
                    LabeledContent("來源網站", value: "isolution.oupchina.com.hk")
                    LabeledContent("設計風格", value: "Apple Liquid Glass (iOS 26+)")
                    LabeledContent("目前狀態", value: screenStatusLabel)
                }
            }
            .navigationTitle("外觀與設定")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") {
                        dismiss()
                    }
                }
            }
            .confirmationDialog(
                "清除所有登入與本地資料？",
                isPresented: $showResetConfirm,
                titleVisibility: .visible
            ) {
                Button("清除並重設", role: .destructive) {
                    controller.clearAllSessionData()
                    dismiss()
                }
                Button("取消", role: .cancel) {}
            } message: {
                Text("這會登出您的 Oxford iSolution 帳號並清除所有離線暫存。")
            }
        }
    }

    @ViewBuilder
    private func themeCard(_ theme: ReadingTheme) -> some View {
        let selected = controller.settings.readingTheme == theme
        Button {
            controller.settings.readingTheme = theme
            controller.applySettings()
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Image(systemName: theme.systemImage)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(selected ? Color.accentColor : .primary)
                    Spacer()
                    if selected {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(Color.accentColor)
                    }
                }
                Text(theme.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.primary)
                Text(theme.subtitle)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
            .padding(12)
            .frame(maxWidth: .infinity, minHeight: 96, alignment: .topLeading)
            .background(themePreviewBackground(theme), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(selected ? Color.accentColor : Color.primary.opacity(0.12), lineWidth: selected ? 2 : 1)
            )
        }
        .buttonStyle(.plain)
    }

    private func themePreviewBackground(_ theme: ReadingTheme) -> Color {
        switch theme {
        case .original: return Color(.secondarySystemGroupedBackground)
        case .warmPaper: return Color(red: 0.97, green: 0.93, blue: 0.84)
        case .lowLight: return Color(red: 0.78, green: 0.80, blue: 0.83)
        case .smartDark: return Color(red: 0.14, green: 0.16, blue: 0.19)
        }
    }

    private var screenStatusLabel: String {
        switch controller.state.screen {
        case .loading: return "載入中"
        case .login: return "登入頁"
        case .bookshelf: return "電子書架"
        case .chapters: return "課本目錄"
        case .units: return "單元章節"
        case .reader: return "課本閱讀器"
        }
    }
}
