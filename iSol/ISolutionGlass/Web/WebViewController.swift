import Foundation
import Observation
import SwiftUI
import UIKit
@preconcurrency import WebKit

enum PageTurnDirection: Equatable {
    case next
    case previous
}

struct PageTurnTransition: Identifiable, Equatable {
    let id = UUID()
    let snapshot: UIImage
    let direction: PageTurnDirection
    let isSpread: Bool
    let style: PageTurnStyle

    static func == (lhs: PageTurnTransition, rhs: PageTurnTransition) -> Bool {
        lhs.id == rhs.id
    }
}

struct PopupWebRequest: Identifiable {
    let id = UUID()
    let webView: WKWebView
    let initialURL: URL?
}

struct JSAlertRequest: Identifiable {
    enum Kind {
        case alert(onConfirm: @MainActor () -> Void)
        case confirm(onResult: @MainActor (Bool) -> Void)
        case prompt(defaultText: String?, onResult: @MainActor (String?) -> Void)
    }

    let id = UUID()
    let message: String
    let kind: Kind
}

@MainActor
@Observable
final class WebViewController: NSObject {
    static let homeURL = URL(string: "https://isolution.oupchina.com.hk/")!
    private static let bridgeHandlerName = "isolBridge"

    var state = BridgeState()
    var isLoading = true
    var estimatedProgress: Double = 0
    var pageTitle = "Oxford iSolution"
    var errorMessage: String?

    var currentZoomScale: CGFloat = 1.0
    var isReaderHUDVisible = true
    var isMarkupExpanded = false
    var showRawWebView = false
    var showAppearanceSheet = false
    var showSettingsSheet = false
    var showGotoPagePrompt = false
    var gotoPageInput = ""

    var selectedBookId = ""
    var selectedBookCoverURL = ""
    var selectedBookTitle = ""
    var isSubmittingLogin = false
    var isTransitioningScreen = false
    var transitionMessage = "正在載入…"
    var pageTurnAnimation: PageTurnTransition?

    var popupRequest: PopupWebRequest?
    var jsAlert: JSAlertRequest?

    let settings: AppSettings
    private(set) var webView: WKWebView?
    private var progressObservation: NSKeyValueObservation?
    private var titleObservation: NSKeyValueObservation?
    private var zoomScaleObservation: NSKeyValueObservation?

    private var viewportSize: CGSize = .zero
    private var lastIsLandscape: Bool?
    private var manualSpreadOverride = false
    private var expectedTargetScreen: ScreenMode?
    private var transitionTimeoutTask: Task<Void, Never>?

    init(settings: AppSettings) {
        self.settings = settings
        super.init()
    }

    func createWebView() -> WKWebView {
        if let existing = webView {
            return existing
        }

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.ignoresViewportScaleLimits = true
        config.defaultWebpagePreferences.preferredContentMode = preferredWKContentMode(for: settings.webContentMode)

        let controller = WKUserContentController()
        let earlyHideScript = WKUserScript(
            source: Self.earlyHideCSSScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        controller.addUserScript(earlyHideScript)

        if let scriptSource = Self.loadBridgeScript() {
            let script = WKUserScript(
                source: scriptSource,
                injectionTime: .atDocumentEnd,
                forMainFrameOnly: true
            )
            controller.addUserScript(script)
        }
        controller.add(WeakScriptMessageHandler(delegate: self), name: Self.bridgeHandlerName)
        config.userContentController = controller

        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.minimumZoomScale = 1.0
        view.scrollView.maximumZoomScale = 4.0
        view.scrollView.bouncesZoom = true
        view.scrollView.decelerationRate = .normal
        view.isOpaque = false
        view.backgroundColor = .systemBackground

        progressObservation = view.observe(\.estimatedProgress, options: [.new]) { [weak self] webView, _ in
            Task { @MainActor [weak self] in
                self?.estimatedProgress = webView.estimatedProgress
            }
        }
        titleObservation = view.observe(\.title, options: [.new]) { [weak self] webView, _ in
            Task { @MainActor [weak self] in
                if let title = webView.title, !title.isEmpty {
                    self?.pageTitle = title
                }
            }
        }
        zoomScaleObservation = view.scrollView.observe(\.zoomScale, options: [.new]) { [weak self] scrollView, _ in
            Task { @MainActor [weak self] in
                self?.currentZoomScale = max(1.0, scrollView.zoomScale)
            }
        }

        self.webView = view
        loadHome()
        return view
    }

    func loadHome() {
        errorMessage = nil
        webView?.load(URLRequest(url: Self.homeURL))
    }

    func reload() {
        errorMessage = nil
        if webView?.url == nil {
            loadHome()
        } else {
            webView?.reload()
        }
    }

    func applySettings() {
        let nativeChrome = settings.useNativeLiquidGlassChrome ? "true" : "false"
        let smartDark = (settings.readingTheme == .smartDark) ? "true" : "false"
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.setNativeChrome(\(nativeChrome));")
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.setSmartDark(\(smartDark));")

        if let webView {
            let targetMode = preferredWKContentMode(for: settings.webContentMode)
            if webView.configuration.defaultWebpagePreferences.preferredContentMode != targetMode {
                webView.configuration.defaultWebpagePreferences.preferredContentMode = targetMode
            }
        }
    }

    func handleViewportSizeChange(_ size: CGSize) {
        guard size.width > 10, size.height > 10 else { return }
        viewportSize = size
        let isLandscape = size.width > size.height
        let orientationChanged = (lastIsLandscape != nil && lastIsLandscape != isLandscape)
        lastIsLandscape = isLandscape

        if orientationChanged {
            manualSpreadOverride = false
        }

        if state.screen == .reader {
            if settings.autoSpreadByOrientation && !manualSpreadOverride {
                setSpreadMode(isLandscape, isManual: false)
            } else {
                fitReaderViewport()
            }
        }
    }

    func submitLogin(username: String, password: String) {
        lightHaptic()
        isSubmittingLogin = true
        beginTransition(to: .bookshelf, message: "正在登入書架…")
        let u = Self.jsStringLiteral(username)
        let p = Self.jsStringLiteral(password)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.submitLogin(\(u), \(p));")
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(6))
            if self?.state.screen == .login {
                self?.isSubmittingLogin = false
                self?.endTransition()
            }
        }
    }

    func triggerForgotPassword() {
        lightHaptic()
        showRawWebView = true
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.clickLoginForgotPassword();")
    }

    func selectFilter(kind: String, filterId: String) {
        lightHaptic()
        let k = Self.jsStringLiteral(kind)
        let f = Self.jsStringLiteral(filterId)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.selectFilter(\(k), \(f));")
    }

    func openBook(_ book: BookCardItem) {
        lightHaptic()
        selectedBookId = book.id
        selectedBookCoverURL = book.coverURL
        selectedBookTitle = book.title
        beginTransition(to: .chapters, message: "正在打開課本…")
        let id = Self.jsStringLiteral(book.id)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.openBook(\(id));")
    }

    func openChapter(_ chapter: ChapterItem) {
        lightHaptic()
        beginTransition(to: .units, message: "正在載入單元目錄…")
        let id = Self.jsStringLiteral(chapter.id)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.openChapter(\(id));")
    }

    func openSection(_ section: SectionItem) {
        lightHaptic()
        beginTransition(to: .reader, message: "正在準備課本頁面…")
        let id = Self.jsStringLiteral(section.id)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.openSection(\(id));")
    }

    func selectUnitTab(_ tab: String) {
        lightHaptic()
        let t = Self.jsStringLiteral(tab)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.selectUnitTab(\(t));")
    }

    func clickDashboard(_ selector: String) {
        lightHaptic()
        let escaped = Self.jsStringLiteral(selector)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.clickDashboard(\(escaped));")
    }

    func clickModule(_ action: String) {
        lightHaptic()
        let target: ScreenMode = (action == "home") ? .bookshelf : (state.screen == .units ? .chapters : .bookshelf)
        let msg = (target == .bookshelf) ? "正在返回書架…" : "正在返回章節…"
        beginTransition(to: target, message: msg)
        let escaped = Self.jsStringLiteral(action)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.clickModule(\(escaped));")
    }

    func exitReaderToModule() {
        lightHaptic()
        beginTransition(to: .units, message: "正在返回目錄…")
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.readerAction(\"home\");")
    }

    func gotoPage(_ page: String) {
        let trimmed = page.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        lightHaptic()
        beginTransition(to: .reader, message: "正在跳轉至第 \(trimmed) 頁…")
        let escaped = Self.jsStringLiteral(trimmed)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.gotoPage(\(escaped));")
    }

    func setSpreadMode(_ wantSpread: Bool, isManual: Bool = true) {
        if isManual {
            lightHaptic()
            manualSpreadOverride = true
        }
        let flag = wantSpread ? "true" : "false"
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.setSpreadMode(\(flag));")
    }

    func fitReaderViewport() {
        guard state.screen == .reader else { return }
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.fitReaderViewport();")
    }

    func resetNativeZoom(animated: Bool = true) {
        guard let scrollView = webView?.scrollView else { return }
        if abs(scrollView.zoomScale - 1.0) > 0.02 {
            scrollView.setZoomScale(1.0, animated: animated)
        }
    }

    func toggleZoomAt(point: CGPoint, in containerView: UIView) {
        guard let webView else { return }
        let scrollView = webView.scrollView
        if scrollView.zoomScale > 1.15 {
            scrollView.setZoomScale(1.0, animated: true)
        } else {
            let targetScale: CGFloat = 2.0
            let converted = containerView.convert(point, to: webView)
            let zoomRectWidth = scrollView.bounds.width / targetScale
            let zoomRectHeight = scrollView.bounds.height / targetScale
            let originX = max(0, (converted.x + scrollView.contentOffset.x) / scrollView.zoomScale - zoomRectWidth / 2)
            let originY = max(0, (converted.y + scrollView.contentOffset.y) / scrollView.zoomScale - zoomRectHeight / 2)
            let rect = CGRect(x: originX, y: originY, width: zoomRectWidth, height: zoomRectHeight)
            scrollView.zoom(to: rect, animated: true)
        }
    }

    func turnPage(_ direction: PageTurnDirection) {
        if direction == .next && !state.reader.hasNext { return }
        if direction == .previous && !state.reader.hasPrev { return }

        UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        resetNativeZoom(animated: false)

        if settings.pageTurnStyle != .none, let snapshot = captureReaderSnapshot() {
            pageTurnAnimation = PageTurnTransition(
                snapshot: snapshot,
                direction: direction,
                isSpread: state.reader.isSpread,
                style: settings.pageTurnStyle
            )
        }

        let action = (direction == .next) ? "next" : "prev"
        let escaped = Self.jsStringLiteral(action)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.readerAction(\(escaped));")
    }

    func readerAction(_ action: String) {
        lightHaptic()
        let escaped = Self.jsStringLiteral(action)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.readerAction(\(escaped));")
    }

    func clearCacheKeepingLogin() {
        let types: Set<String> = [
            WKWebsiteDataTypeDiskCache,
            WKWebsiteDataTypeMemoryCache,
            WKWebsiteDataTypeOfflineWebApplicationCache
        ]
        WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) { [weak self] in
            Task { @MainActor [weak self] in
                self?.reload()
            }
        }
    }

    func clearAllSessionData() {
        let types = WKWebsiteDataStore.allWebsiteDataTypes()
        WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) { [weak self] in
            Task { @MainActor [weak self] in
                self?.isReaderHUDVisible = true
                self?.isMarkupExpanded = false
                self?.showRawWebView = false
                self?.settings.lastRead = nil
                self?.loadHome()
            }
        }
    }

    private func beginTransition(to target: ScreenMode?, message: String) {
        expectedTargetScreen = target
        transitionMessage = message
        isTransitioningScreen = true
        transitionTimeoutTask?.cancel()
        transitionTimeoutTask = Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(3.5))
            guard !Task.isCancelled else { return }
            self?.endTransition()
        }
    }

    private func endTransition() {
        transitionTimeoutTask?.cancel()
        transitionTimeoutTask = nil
        expectedTargetScreen = nil
        isTransitioningScreen = false
    }

    private func isDestinationReady(for decoded: BridgeState) -> Bool {
        if decoded.hasActiveDialog || errorMessage != nil {
            return true
        }
        if let expected = expectedTargetScreen, decoded.screen != expected {
            return false
        }
        switch decoded.screen {
        case .loading:
            return false
        case .login:
            return true
        case .bookshelf:
            return !decoded.bookshelf.books.isEmpty
        case .chapters:
            return !decoded.module.chapters.isEmpty
        case .units:
            return !decoded.module.sections.isEmpty || decoded.module.activeTab != "content"
        case .reader:
            if !decoded.reader.isPageReady { return false }
            if settings.autoSpreadByOrientation && !manualSpreadOverride {
                return decoded.reader.isSpread == currentIsLandscape()
            }
            return true
        }
    }

    private func currentIsLandscape() -> Bool {
        if viewportSize.width > 10 && viewportSize.height > 10 {
            return viewportSize.width > viewportSize.height
        }
        if let bounds = webView?.bounds, bounds.width > 10 && bounds.height > 10 {
            return bounds.width > bounds.height
        }
        return false
    }

    private func captureReaderSnapshot() -> UIImage? {
        guard let webView, webView.bounds.width > 10, webView.bounds.height > 10 else { return nil }
        let renderer = UIGraphicsImageRenderer(bounds: webView.bounds)
        return renderer.image { _ in
            webView.drawHierarchy(in: webView.bounds, afterScreenUpdates: false)
        }
    }

    private func updateScrollGestureForDrawingTool(_ tool: DrawingTool) {
        guard let scrollView = webView?.scrollView else { return }
        if state.screen == .reader && tool != .pointer {
            scrollView.panGestureRecognizer.minimumNumberOfTouches = 2
        } else {
            scrollView.panGestureRecognizer.minimumNumberOfTouches = 1
        }
    }

    private func persistLastReadIfInReader() {
        guard state.screen == .reader else { return }
        let page = state.reader.pageLabel
        let title = !selectedBookTitle.isEmpty ? selectedBookTitle : state.module.bookTitle
        guard !title.isEmpty || !selectedBookId.isEmpty else { return }
        settings.lastRead = LastReadRecord(
            bookId: selectedBookId,
            bookTitle: title.isEmpty ? "Oxford e-Book" : title,
            coverURL: selectedBookCoverURL,
            chapterTitle: state.module.unitTitle,
            pageLabel: page,
            updatedAt: Date()
        )
    }

    private func evaluateBridge(_ js: String) {
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func lightHaptic() {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    private func preferredWKContentMode(for pref: WebContentModePreference) -> WKWebpagePreferences.ContentMode {
        switch pref {
        case .automatic: return .recommended
        case .mobile: return .mobile
        case .desktop: return .desktop
        }
    }

    private static func jsStringLiteral(_ value: String) -> String {
        guard let data = try? JSONEncoder().encode(value),
              let encoded = String(data: data, encoding: .utf8) else {
            return "\"\""
        }
        return encoded
    }

    private static let earlyHideCSSScript = """
    (() => {
      try {
        document.documentElement.classList.add('isol-glass-native-chrome');
        const style = document.createElement('style');
        style.id = 'isol-glass-early-style';
        style.textContent = `
          html.isol-glass-native-chrome .ebook-toolbar,
          html.isol-glass-native-chrome .ebk-drawing-toolbar,
          html.isol-glass-native-chrome .loading,
          html.isol-glass-native-chrome .loading-overlay,
          html.isol-glass-native-chrome #loading {
            opacity: 0 !important;
            pointer-events: none !important;
            visibility: hidden !important;
          }
        `;
        (document.head || document.documentElement).appendChild(style);
      } catch (_) {}
    })();
    """

    private static func loadBridgeScript() -> String? {
        guard let url = Bundle.main.url(forResource: "ISolutionBridge", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8) else {
            return nil
        }
        return source
    }
}

extension WebViewController: WKScriptMessageHandler {
    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard message.name == Self.bridgeHandlerName,
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else {
            return
        }

        if type == "centerTap" {
            if state.screen == .reader && !isMarkupExpanded && !showRawWebView && !state.hasActiveDialog {
                withAnimation(.spring(response: 0.30, dampingFraction: 0.86)) {
                    isReaderHUDVisible.toggle()
                }
            }
            return
        }

        guard type == "state",
              let rawState = body["state"],
              JSONSerialization.isValidJSONObject(rawState),
              let data = try? JSONSerialization.data(withJSONObject: rawState),
              let decoded = try? JSONDecoder().decode(BridgeState.self, from: data) else {
            return
        }

        let previousScreen = state.screen
        state = decoded

        if decoded.screen != .login {
            isSubmittingLogin = false
        }

        if !decoded.module.bookTitle.isEmpty {
            selectedBookTitle = decoded.module.bookTitle
        }

        updateScrollGestureForDrawingTool(decoded.reader.parsedTool)

        if previousScreen != decoded.screen {
            showRawWebView = false
            resetNativeZoom(animated: false)

            if decoded.screen == .reader {
                isReaderHUDVisible = true
                manualSpreadOverride = false
                if settings.autoSpreadByOrientation {
                    let wantSpread = currentIsLandscape()
                    setSpreadMode(wantSpread, isManual: false)
                } else {
                    fitReaderViewport()
                }
            } else {
                isMarkupExpanded = false
                if decoded.screen != .units && decoded.screen != .chapters {
                    webView?.scrollView.panGestureRecognizer.minimumNumberOfTouches = 1
                }
            }
        }

        if isTransitioningScreen && isDestinationReady(for: decoded) {
            endTransition()
        }

        persistLastReadIfInReader()
    }
}

extension WebViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        isLoading = true
        errorMessage = nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isLoading = false
        applySettings()
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.syncNow();")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        isLoading = false
        isSubmittingLogin = false
        endTransition()
        let nsError = error as NSError
        if nsError.code != NSURLErrorCancelled {
            errorMessage = error.localizedDescription
        }
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        isLoading = false
        isSubmittingLogin = false
        endTransition()
        let nsError = error as NSError
        if nsError.code != NSURLErrorCancelled {
            errorMessage = error.localizedDescription
        }
    }
}

extension WebViewController: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if navigationAction.targetFrame == nil {
            let popup = WKWebView(frame: .zero, configuration: configuration)
            popupRequest = PopupWebRequest(webView: popup, initialURL: navigationAction.request.url)
            return popup
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping @MainActor () -> Void
    ) {
        isSubmittingLogin = false
        endTransition()
        jsAlert = JSAlertRequest(message: message, kind: .alert(onConfirm: completionHandler))
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping @MainActor (Bool) -> Void
    ) {
        jsAlert = JSAlertRequest(message: message, kind: .confirm(onResult: completionHandler))
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping @MainActor (String?) -> Void
    ) {
        jsAlert = JSAlertRequest(
            message: prompt,
            kind: .prompt(defaultText: defaultText, onResult: completionHandler)
        )
    }
}

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}
