import SwiftUI

struct SettingsGlassSheet: View {
    @Bindable var controller: WebViewController
    @Environment(\.dismiss) private var dismiss
    @State private var showResetConfirm = false

    var body: some View {
        NavigationStack {
            List {
                Section("Apple Books 閱讀體驗") {
                    Picker(selection: Binding(
                        get: { controller.settings.readingTheme },
                        set: { newValue in
                            controller.settings.readingTheme = newValue
                            controller.applySettings()
                        }
                    )) {
                        ForEach(ReadingTheme.allCases) { theme in
                            Text(theme.title).tag(theme)
                        }
                    } label: {
                        Label("紙張主題", systemImage: "doc.richtext")
                    }

                    Picker(selection: Binding(
                        get: { controller.settings.pageTurnStyle },
                        set: { controller.settings.pageTurnStyle = $0 }
                    )) {
                        ForEach(PageTurnStyle.allCases) { style in
                            Text(style.title).tag(style)
                        }
                    } label: {
                        Label("翻頁動畫", systemImage: "book.pages")
                    }

                    Toggle(isOn: Binding(
                        get: { controller.settings.autoSpreadByOrientation },
                        set: { controller.settings.autoSpreadByOrientation = $0 }
                    )) {
                        Label("橫屏雙頁・豎屏單頁（自動）", systemImage: "ipad.landscape")
                    }

                    Picker(selection: Binding(
                        get: { controller.settings.edgeButtonStyle },
                        set: { controller.settings.edgeButtonStyle = $0 }
                    )) {
                        ForEach(EdgeButtonStyle.allCases) { style in
                            Text(style.title).tag(style)
                        }
                    } label: {
                        Label("常駐左右翻頁鍵", systemImage: "chevron.left.chevron.right")
                    }
                }

                Section("原生介面與網頁相容") {
                    Toggle(isOn: Binding(
                        get: { controller.settings.useNativeLiquidGlassChrome },
                        set: { newValue in
                            controller.settings.useNativeLiquidGlassChrome = newValue
                            controller.applySettings()
                        }
                    )) {
                        Label("隱藏網頁舊工具列", systemImage: "sparkles")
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
                        Label("網頁引擎模式", systemImage: "macbook.and.ipad")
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
                    LabeledContent("架構版本", value: "v2.1.0 Apple Books × Liquid Glass")
                    LabeledContent("目前狀態", value: screenStatusLabel)
                }
            }
            .navigationTitle("系統與外觀設定")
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
                Text("這會登出您的 Oxford iSolution 帳號並清除所有本地資料。")
            }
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
