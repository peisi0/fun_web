import SwiftUI

struct MainContainerView: View {
    @State private var settings: AppSettings
    @State private var controller: WebViewController
    @State private var promptInput = ""

    init() {
        let settings = AppSettings()
        _settings = State(initialValue: settings)
        _controller = State(initialValue: WebViewController(settings: settings))
    }

    var body: some View {
        ZStack {
            ISolutionWebView(controller: controller)
                .ignoresSafeArea(edges: webViewIgnoredEdges)

            readingComfortOverlay

            VStack(spacing: 8) {
                if controller.isLoading && controller.estimatedProgress < 0.99 {
                    ProgressView(value: controller.estimatedProgress)
                        .progressViewStyle(.linear)
                        .tint(.accentColor)
                        .padding(.horizontal, 20)
                        .padding(.top, 2)
                }

                if let errorMessage = controller.errorMessage {
                    errorBanner(errorMessage)
                }

                Spacer()
            }

            if controller.settings.useNativeLiquidGlassChrome {
                activeGlassChrome
            } else {
                minimalFallbackTrigger
            }
        }
        .sheet(isPresented: $controller.showSettingsSheet) {
            SettingsGlassSheet(controller: controller)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(item: $controller.popupRequest) { request in
            PopupWebSheet(request: request)
        }
        .alert("跳轉至指定頁碼", isPresented: $controller.showGotoPagePrompt) {
            TextField("頁碼（例如 12）", text: $controller.gotoPageInput)
                .keyboardType(.numbersAndPunctuation)
            Button("前往") {
                controller.gotoPage(controller.gotoPageInput)
            }
            Button("取消", role: .cancel) {}
        }
        .alert(
            "iSolution 提示",
            isPresented: Binding(
                get: { controller.jsAlert != nil },
                set: { isPresented in
                    if !isPresented, let pending = controller.jsAlert {
                        resolveCancelledJSAlert(pending)
                    }
                }
            ),
            presenting: controller.jsAlert
        ) { request in
            switch request.kind {
            case .alert(let onConfirm):
                Button("確定") {
                    onConfirm()
                    controller.jsAlert = nil
                }
            case .confirm(let onResult):
                Button("取消", role: .cancel) {
                    onResult(false)
                    controller.jsAlert = nil
                }
                Button("確定") {
                    onResult(true)
                    controller.jsAlert = nil
                }
            case .prompt(let defaultText, let onResult):
                TextField(defaultText ?? "", text: $promptInput)
                Button("取消", role: .cancel) {
                    onResult(nil)
                    controller.jsAlert = nil
                }
                Button("確定") {
                    onResult(promptInput)
                    controller.jsAlert = nil
                }
            }
        } message: { request in
            Text(request.message)
        }
        .onChange(of: controller.jsAlert?.id) { _, _ in
            if case .prompt(let defaultText, _) = controller.jsAlert?.kind {
                promptInput = defaultText ?? ""
            }
        }
    }

    private var webViewIgnoredEdges: Edge.Set {
        switch controller.state.screen {
        case .reader, .login:
            return [.all]
        default:
            return [.horizontal, .bottom]
        }
    }

    @ViewBuilder
    private var readingComfortOverlay: some View {
        switch controller.settings.readingTheme {
        case .original, .smartDark:
            EmptyView()
        case .warmPaper:
            Color(red: 0.96, green: 0.87, blue: 0.68)
                .opacity(0.28)
                .blendMode(.multiply)
                .ignoresSafeArea()
                .allowsHitTesting(false)
        case .lowLight:
            Color.black
                .opacity(0.24)
                .ignoresSafeArea()
                .allowsHitTesting(false)
        }
    }

    @ViewBuilder
    private var activeGlassChrome: some View {
        switch controller.state.screen {
        case .loading, .login:
            VStack {
                HStack {
                    Spacer()
                    GlassEffectContainer(spacing: 8) {
                        HStack(spacing: 8) {
                            Button {
                                controller.reload()
                            } label: {
                                Image(systemName: "arrow.clockwise")
                                    .font(.subheadline.weight(.semibold))
                                    .frame(width: 20, height: 20)
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel("重新載入")

                            Button {
                                controller.showSettingsSheet = true
                            } label: {
                                Image(systemName: "slider.horizontal.3")
                                    .font(.subheadline.weight(.semibold))
                                    .frame(width: 20, height: 20)
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel("設定")
                        }
                    }
                    .padding(.trailing, 14)
                    .padding(.top, 6)
                }
                Spacer()
            }

        case .bookshelf:
            VStack {
                BookshelfGlassBar(controller: controller)
                Spacer()
            }

        case .chapters, .units:
            VStack {
                ModuleGlassBar(controller: controller)
                Spacer()
            }

        case .reader:
            ReaderGlassChrome(controller: controller)
        }
    }

    private var minimalFallbackTrigger: some View {
        VStack {
            HStack {
                Spacer()
                Button {
                    controller.showSettingsSheet = true
                } label: {
                    Image(systemName: "sparkles")
                        .font(.subheadline.weight(.semibold))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .padding(.trailing, 14)
                .padding(.top, 6)
                .accessibilityLabel("開啟 Liquid Glass 設定")
            }
            Spacer()
        }
    }

    private func errorBanner(_ message: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: "wifi.exclamationmark")
                .foregroundStyle(.orange)
            Text(message)
                .font(.caption)
                .lineLimit(2)
            Spacer()
            Button("重試") {
                controller.reload()
            }
            .font(.caption.weight(.semibold))
            .buttonStyle(.glass)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .glassEffect(.regular.interactive(), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .padding(.horizontal, 16)
    }

    private func resolveCancelledJSAlert(_ pending: JSAlertRequest) {
        switch pending.kind {
        case .alert(let onConfirm):
            onConfirm()
        case .confirm(let onResult):
            onResult(false)
        case .prompt(_, let onResult):
            onResult(nil)
        }
        controller.jsAlert = nil
    }
}
