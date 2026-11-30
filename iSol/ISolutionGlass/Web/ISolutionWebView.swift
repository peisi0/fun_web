import SwiftUI
import WebKit

struct ISolutionWebView: UIViewRepresentable {
    let controller: WebViewController

    func makeCoordinator() -> Coordinator {
        Coordinator(controller: controller)
    }

    func makeUIView(context: Context) -> ContainerWebView {
        let webView = controller.createWebView()
        let container = ContainerWebView(webView: webView) { [weak controller] size in
            controller?.handleViewportSizeChange(size)
        }
        context.coordinator.attachGestures(to: container)
        return container
    }

    func updateUIView(_ uiView: ContainerWebView, context: Context) {}

    @MainActor
    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        weak var controller: WebViewController?
        private weak var attachedView: UIView?

        init(controller: WebViewController) {
            self.controller = controller
        }

        func attachGestures(to view: UIView) {
            attachedView = view

            let doubleTap = UITapGestureRecognizer(target: self, action: #selector(handleDoubleTap(_:)))
            doubleTap.numberOfTapsRequired = 2
            doubleTap.delegate = self
            view.addGestureRecognizer(doubleTap)
        }

        @objc private func handleDoubleTap(_ recognizer: UITapGestureRecognizer) {
            guard let attachedView else { return }
            let location = recognizer.location(in: attachedView)
            controller?.toggleZoomAt(point: location, in: attachedView)
        }

        func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
            guard let controller else { return false }
            return controller.state.screen == .reader &&
                !controller.state.hasActiveDialog &&
                !controller.showRawWebView &&
                controller.state.reader.parsedTool == .pointer
        }

        func gestureRecognizer(
            _ gestureRecognizer: UIGestureRecognizer,
            shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
        ) -> Bool {
            true
        }
    }
}

final class ContainerWebView: UIView {
    private let webView: WKWebView
    private let onResize: (CGSize) -> Void
    private var lastSize: CGSize = .zero
    private var resizeTask: Task<Void, Never>?

    init(webView: WKWebView, onResize: @escaping (CGSize) -> Void) {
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
        guard currentSize != .zero else { return }
        let didSizeChangeSignificantly =
            lastSize == .zero ||
            abs(currentSize.width - lastSize.width) > 4 ||
            abs(currentSize.height - lastSize.height) > 4
        guard didSizeChangeSignificantly else { return }

        let isInitial = (lastSize == .zero)
        lastSize = currentSize

        if isInitial {
            onResize(currentSize)
            return
        }

        resizeTask?.cancel()
        resizeTask = Task { @MainActor [onResize, currentSize] in
            try? await Task.sleep(for: .milliseconds(160))
            guard !Task.isCancelled else { return }
            onResize(currentSize)
        }
    }
}
