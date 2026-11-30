import Foundation
import Observation
import UIKit
@preconcurrency import WebKit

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

    var isFocusMode = false
    var isMarkupExpanded = false
    var bookshelfSearchText = ""
    var showSettingsSheet = false
    var showGotoPagePrompt = false
    var gotoPageInput = ""

    var popupRequest: PopupWebRequest?
    var jsAlert: JSAlertRequest?

    let settings: AppSettings
    private(set) var webView: WKWebView?
    private var progressObservation: NSKeyValueObservation?
    private var titleObservation: NSKeyValueObservation?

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
        config.defaultWebpagePreferences.preferredContentMode = preferredWKContentMode(for: settings.webContentMode)

        let controller = WKUserContentController()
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

    func filterBooks(_ query: String) {
        bookshelfSearchText = query
        let escaped = Self.jsStringLiteral(query)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.filterBooks(\(escaped));")
    }

    func clickDashboard(_ selector: String) {
        lightHaptic()
        let escaped = Self.jsStringLiteral(selector)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.clickDashboard(\(escaped));")
    }

    func clickModule(_ action: String) {
        lightHaptic()
        let escaped = Self.jsStringLiteral(action)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.clickModule(\(escaped));")
    }

    func gotoPage(_ page: String) {
        let trimmed = page.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        lightHaptic()
        let escaped = Self.jsStringLiteral(trimmed)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.gotoPage(\(escaped));")
    }

    func readerAction(_ action: String) {
        lightHaptic()
        let escaped = Self.jsStringLiteral(action)
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.readerAction(\(escaped));")
        if settings.autoHideChromeOnPageTurn && (action == "prev" || action == "next") {
            isFocusMode = true
        }
    }

    func refitReader() {
        guard state.screen == .reader else { return }
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.refitReader();")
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
                self?.bookshelfSearchText = ""
                self?.isFocusMode = false
                self?.isMarkupExpanded = false
                self?.loadHome()
            }
        }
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
              JSONSerialization.isValidJSONObject(body),
              let data = try? JSONSerialization.data(withJSONObject: body),
              let decoded = try? JSONDecoder().decode(BridgeState.self, from: data) else {
            return
        }

        let previousScreen = state.screen
        state = decoded
        if previousScreen != decoded.screen {
            if decoded.screen != .reader {
                isFocusMode = false
                isMarkupExpanded = false
            }
            if decoded.screen != .bookshelf && !bookshelfSearchText.isEmpty {
                bookshelfSearchText = ""
            }
        }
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
        if !bookshelfSearchText.isEmpty {
            filterBooks(bookshelfSearchText)
        }
        evaluateBridge("window.__ISolGlass && window.__ISolGlass.syncNow();")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        isLoading = false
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
