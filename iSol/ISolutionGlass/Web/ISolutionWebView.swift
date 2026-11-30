import SwiftUI
import WebKit

struct ISolutionWebView: UIViewRepresentable {
    let controller: WebViewController

    func makeCoordinator() -> Coordinator {
        Coordinator(controller: controller)
    }

    func makeUIView(context: Context) -> ContainerWebView {
        let webView = controller.createWebView()
        let container = ContainerWebView(webView: webView) { [weak controller] in
            controller?.fitReaderViewport()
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

            let swipeLeft = UISwipeGestureRecognizer(target: self, action: #selector(handleSwipeLeft))
            swipeLeft.direction = .left
            swipeLeft.delegate = self

            let swipeRight = UISwipeGestureRecognizer(target: self, action: #selector(handleSwipeRight))
            swipeRight.direction = .right
            swipeRight.delegate = self

            let doubleTap = UITapGestureRecognizer(target: self, action: #selector(handleDoubleTap(_:)))
            doubleTap.numberOfTapsRequired = 2
            doubleTap.delegate = self

            view.addGestureRecognizer(swipeLeft)
            view.addGestureRecognizer(swipeRight)
            view.addGestureRecognizer(doubleTap)
        }

        @objc private func handleSwipeLeft() {
            controller?.turnPage(.next)
        }

        @objc private func handleSwipeRight() {
            controller?.turnPage(.previous)
        }

        @objc private func handleDoubleTap(_ recognizer: UITapGestureRecognizer) {
            guard let attachedView else { return }
            let location = recognizer.location(in: attachedView)
            controller?.toggleZoomAt(point: location, in: attachedView)
        }

        func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
            guard let controller else { return false }
            guard controller.state.screen == .reader,
                  !controller.state.hasActiveDialog,
                  !controller.showRawWebView,
                  controller.state.reader.parsedTool == .pointer else {
                return false
            }

            if gestureRecognizer is UISwipeGestureRecognizer {
                return controller.currentZoomScale <= 1.06
            }
            return true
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
            try? await Task.sleep(for: .milliseconds(220))
            guard !Task.isCancelled else { return }
            onResize()
        }
    }
}
