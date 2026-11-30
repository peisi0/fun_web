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

    private var shouldRevealWebView: Bool {
        if controller.showRawWebView || controller.state.hasActiveDialog {
            return true
        }
        if controller.state.screen == .reader && controller.state.reader.isPageReady && !controller.isTransitioningScreen {
            return true
        }
        if controller.state.screen == .units && controller.state.module.activeTab != "content" {
            return true
        }
        return false
    }

    private var isShowingTransitionCurtain: Bool {
        guard !controller.showRawWebView, !controller.state.hasActiveDialog else { return false }
        if controller.isTransitioningScreen {
            return true
        }
        if controller.state.screen == .reader && !controller.state.reader.isPageReady {
            return true
        }
        return false
    }

    var body: some View {
        ZStack {
            // Persistent WKWebView always mounted so Abacus sessions, DRM, audio & SVG sync never drop
            ISolutionWebView(controller: controller)
                .ignoresSafeArea(edges: webViewIgnoredEdges)
                .opacity(shouldRevealWebView ? 1.0 : 0.01)

            if let transition = controller.pageTurnAnimation,
               controller.state.screen == .reader,
               !isShowingTransitionCurtain {
                PageTurnOverlay(transition: transition) {
                    if controller.pageTurnAnimation?.id == transition.id {
                        controller.pageTurnAnimation = nil
                    }
                }
            }

            if !controller.showRawWebView && !controller.state.hasActiveDialog {
                nativeExperienceLayer
                    .transition(.opacity.animation(.easeInOut(duration: 0.18)))
            } else if controller.showRawWebView && !controller.state.hasActiveDialog {
                rawWebFallbackOverlay
            }

            if isShowingTransitionCurtain && controller.state.screen != .loading {
                nativeLoadingOverlay(message: controller.transitionMessage)
                    .transition(.opacity.animation(.easeInOut(duration: 0.18)))
            }

            if controller.state.screen == .reader && !isShowingTransitionCurtain {
                readingComfortOverlay
            }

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
        }
        .sheet(isPresented: $controller.showAppearanceSheet) {
            ReaderAppearanceSheet(controller: controller)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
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

    @ViewBuilder
    private var nativeExperienceLayer: some View {
        switch controller.state.screen {
        case .loading:
            loadingGlassSplash
        case .login:
            NativeLoginView(controller: controller)
        case .bookshelf:
            NativeBookshelfView(controller: controller)
        case .chapters, .units:
            NativeModuleView(controller: controller)
        case .reader:
            ReaderGlassHUD(controller: controller)
        }
    }

    private var loadingGlassSplash: some View {
        ZStack {
            LinearGradient(
                colors: [
                    Color(red: 0.05, green: 0.14, blue: 0.27),
                    Color(red: 0.09, green: 0.34, blue: 0.39),
                    Color(red: 0.18, green: 0.62, blue: 0.44)
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            VStack(spacing: 14) {
                ProgressView()
                    .controlSize(.large)
                    .tint(.white)
                Text("正在連接 Oxford iSolution…")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.white.opacity(0.9))
            }
            .padding(.horizontal, 26)
            .padding(.vertical, 22)
            .glassEffect(.regular, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
    }

    private func nativeLoadingOverlay(message: String) -> some View {
        ZStack {
            Color(.systemBackground)
                .ignoresSafeArea()

            RadialGradient(
                colors: [
                    Color.accentColor.opacity(0.14),
                    Color.clear
                ],
                center: .center,
                startRadius: 20,
                endRadius: 340
            )
            .ignoresSafeArea()

            VStack(spacing: 14) {
                ProgressView()
                    .controlSize(.large)
                Text(message.isEmpty ? "正在準備畫面…" : message)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)
            }
            .padding(.horizontal, 28)
            .padding(.vertical, 22)
            .glassEffect(.regular, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
    }

    private var rawWebFallbackOverlay: some View {
        VStack {
            HStack {
                Spacer()
                Button {
                    controller.showRawWebView = false
                } label: {
                    Label("返回 Liquid Glass", systemImage: "sparkles")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                }
                .buttonStyle(.glassProminent)
                .tint(.accentColor)
                .padding(.trailing, 14)
                .padding(.top, 8)
            }
            Spacer()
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
        ZStack {
            switch controller.settings.readingTheme {
            case .original, .smartDark:
                EmptyView()
            case .warmPaper:
                Color(red: 0.96, green: 0.87, blue: 0.68)
                    .opacity(0.28)
                    .blendMode(.multiply)
            case .lowLight:
                Color.black
                    .opacity(0.24)
            }

            if controller.settings.readerDimAmount > 0.01 {
                Color.black
                    .opacity(controller.settings.readerDimAmount)
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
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
