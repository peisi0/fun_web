import AVFoundation
import UIKit
import WebKit

final class ViewController: UIViewController, WKUIDelegate, WKScriptMessageHandler {
    private var webView: WKWebView!
    private var server: LocalHttpServer?

    private let lightHaptic = UIImpactFeedbackGenerator(style: .light)
    private let mediumHaptic = UIImpactFeedbackGenerator(style: .medium)
    private let heavyHaptic = UIImpactFeedbackGenerator(style: .heavy)

    override var prefersStatusBarHidden: Bool { false }
    override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.80, green: 0.81, blue: 0.80, alpha: 1.0)

        configureAudioSession()
        lightHaptic.prepare()
        mediumHaptic.prepare()
        heavyHaptic.prepare()

        setupWebView()
        startBundledApp()
    }

    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(
                .playAndRecord,
                mode: .default,
                options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP]
            )
            try session.setPreferredSampleRate(48000)
            try session.setActive(true)
        } catch {
            // Keep app running even if session activation is deferred
        }
    }

    private func setupWebView() {
        let contentController = WKUserContentController()
        contentController.add(self, name: "vm7Haptic")
        contentController.add(self, name: "vm7Export")

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()

        let wv = WKWebView(frame: view.bounds, configuration: config)
        wv.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        wv.uiDelegate = self
        wv.isOpaque = true
        wv.backgroundColor = UIColor(red: 0.80, green: 0.81, blue: 0.80, alpha: 1.0)
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.bounces = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.scrollView.showsVerticalScrollIndicator = false
        wv.scrollView.showsHorizontalScrollIndicator = false

        view.addSubview(wv)
        self.webView = wv
    }

    private func startBundledApp() {
        guard
            let htmlURL = Bundle.main.url(forResource: "index", withExtension: "html"),
            let htmlData = try? Data(contentsOf: htmlURL)
        else {
            webView.loadHTMLString(
                "<html><body style='background:#141517;color:#fff;font-family:monospace;padding:40px;'>VM–7 bundle index.html missing.</body></html>",
                baseURL: nil
            )
            return
        }

        let httpServer = LocalHttpServer(htmlData: htmlData)
        self.server = httpServer
        httpServer.start(preferredPort: 48712) { [weak self] port in
            guard let self = self, let port = port,
                  let url = URL(string: "http://127.0.0.1:\(port)/")
            else {
                self?.webView.load(htmlData, mimeType: "text/html", characterEncodingName: "utf-8", baseURL: URL(string: "http://localhost/")!)
                return
            }
            let req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
            self.webView.load(req)
        }
    }

    // Grant WKWebView microphone capture permission cleanly once iOS grants system mic permission
    @available(iOS 15.0, *)
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.grant)
    }

    // Native iOS Haptics & File Share Sheet bridge
    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        if message.name == "vm7Haptic" {
            let dict = message.body as? [String: Any]
            let style = dict?["style"] as? String ?? "light"
            switch style {
            case "heavy":
                heavyHaptic.impactOccurred()
            case "medium":
                mediumHaptic.impactOccurred()
            default:
                lightHaptic.impactOccurred()
            }
            return
        }

        if message.name == "vm7Export" {
            guard
                let dict = message.body as? [String: Any],
                let filename = dict["filename"] as? String,
                let base64 = dict["base64"] as? String,
                let fileData = Data(base64Encoded: base64)
            else {
                return
            }

            let safeName = (filename as NSString).lastPathComponent
            let tmpURL = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)
            do {
                try fileData.write(to: tmpURL, options: .atomic)
                DispatchQueue.main.async { [weak self] in
                    guard let self = self else { return }
                    let activity = UIActivityViewController(activityItems: [tmpURL], applicationActivities: nil)
                    if let pop = activity.popoverPresentationController {
                        pop.sourceView = self.view
                        pop.sourceRect = CGRect(x: self.view.bounds.midX, y: self.view.bounds.maxY - 80, width: 1, height: 1)
                    }
                    self.present(activity, animated: true)
                }
            } catch {
                // Ignore temp write errors
            }
        }
    }

    deinit {
        server?.stop()
    }
}
