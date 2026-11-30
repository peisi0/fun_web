import SwiftUI
import WebKit

struct PopupWebSheet: View {
    let request: PopupWebRequest
    @Environment(\.dismiss) private var dismiss
    @State private var canGoBack = false
    @State private var canGoForward = false
    @State private var currentURL: URL?

    var body: some View {
        NavigationStack {
            PopupRepresentable(
                webView: request.webView,
                canGoBack: $canGoBack,
                canGoForward: $canGoForward,
                currentURL: $currentURL
            )
            .ignoresSafeArea(edges: .bottom)
            .navigationTitle("附加資源")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .topBarLeading) {
                    Button {
                        request.webView.goBack()
                    } label: {
                        Image(systemName: "chevron.left")
                    }
                    .disabled(!canGoBack)

                    Button {
                        request.webView.goForward()
                    } label: {
                        Image(systemName: "chevron.right")
                    }
                    .disabled(!canGoForward)
                }

                ToolbarItemGroup(placement: .topBarTrailing) {
                    if let shareURL = currentURL ?? request.initialURL {
                        ShareLink(item: shareURL) {
                            Image(systemName: "square.and.arrow.up")
                        }
                    }

                    Button {
                        request.webView.reload()
                    } label: {
                        Image(systemName: "arrow.clockwise")
                    }

                    Button("完成") {
                        dismiss()
                    }
                }
            }
        }
    }
}

private struct PopupRepresentable: UIViewRepresentable {
    let webView: WKWebView
    @Binding var canGoBack: Bool
    @Binding var canGoForward: Bool
    @Binding var currentURL: URL?

    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }

    func makeUIView(context: Context) -> WKWebView {
        webView.navigationDelegate = context.coordinator
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        let parent: PopupRepresentable

        init(_ parent: PopupRepresentable) {
            self.parent = parent
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            Task { @MainActor in
                parent.canGoBack = webView.canGoBack
                parent.canGoForward = webView.canGoForward
                parent.currentURL = webView.url
            }
        }
    }
}
