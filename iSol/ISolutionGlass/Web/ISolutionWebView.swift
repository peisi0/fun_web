import SwiftUI
import WebKit

struct ISolutionWebView: UIViewRepresentable {
    let controller: WebViewController

    func makeUIView(context: Context) -> ContainerWebView {
        let webView = controller.createWebView()
        let container = ContainerWebView(webView: webView) { [weak controller] in
            controller?.refitReader()
        }
        return container
    }

    func updateUIView(_ uiView: ContainerWebView, context: Context) {}
}

final class ContainerWebView: UIView {
    private let webView: WKWebView
    private let onResize: () -> Void
    private var lastSize: CGSize = .zero
    private var resizeTask: Task<Void, Never>?

    init(webView: WKWebView, onResize: @escaping () -> Void) {
        self.webView = webView
        self.onResize = onResize
        super.init(frame: .zero)

        webView.translatesAutoresizingMaskIntoConstraints = false
        addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: topAnchor),
            webView.leadingAnchor.constraint(equalTo: leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: bottomAnchor)
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let currentSize = bounds.size
        guard currentSize != .zero, currentSize != lastSize else { return }
        let didSizeChangeSignificantly =
            abs(currentSize.width - lastSize.width) > 12 ||
            abs(currentSize.height - lastSize.height) > 12
        lastSize = currentSize

        guard didSizeChangeSignificantly else { return }
        resizeTask?.cancel()
        resizeTask = Task { @MainActor [onResize] in
            try? await Task.sleep(for: .milliseconds(250))
            guard !Task.isCancelled else { return }
            onResize()
        }
    }
}
