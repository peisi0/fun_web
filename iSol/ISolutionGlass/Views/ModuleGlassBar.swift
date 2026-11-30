import SwiftUI

struct ModuleGlassBar: View {
    @Bindable var controller: WebViewController

    var body: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(spacing: 10) {
                Button {
                    controller.clickModule("back")
                } label: {
                    Image(systemName: "chevron.left")
                        .font(.body.weight(.semibold))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("返回")

                VStack(spacing: 1) {
                    Text(primaryTitle)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    if let subtitle = secondaryTitle, !subtitle.isEmpty {
                        Text(subtitle)
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .glassEffect(.regular, in: .capsule)

                Spacer(minLength: 4)

                if controller.state.screen == .units && controller.state.module.hasGotoPage {
                    Button {
                        controller.gotoPageInput = ""
                        controller.showGotoPagePrompt = true
                    } label: {
                        Image(systemName: "arrow.right.doc.on.clipboard")
                            .font(.body.weight(.medium))
                            .frame(width: 22, height: 22)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("跳轉頁碼")
                }

                Button {
                    controller.clickModule("home")
                } label: {
                    Image(systemName: "house")
                        .font(.body.weight(.medium))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("返回書架")

                Button {
                    controller.showSettingsSheet = true
                } label: {
                    Image(systemName: "slider.horizontal.3")
                        .font(.body.weight(.medium))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("設定")
            }
            .padding(.horizontal, 14)
            .padding(.top, 6)
        }
    }

    private var primaryTitle: String {
        let mod = controller.state.module
        if controller.state.screen == .units {
            if !mod.unitTitle.isEmpty { return mod.unitTitle }
            if !mod.bookTitle.isEmpty { return mod.bookTitle }
        }
        if !mod.bookTitle.isEmpty { return mod.bookTitle }
        if !mod.subjectTitle.isEmpty { return mod.subjectTitle }
        return controller.state.screen == .units ? "章節內容" : "電子課本目錄"
    }

    private var secondaryTitle: String? {
        let mod = controller.state.module
        if controller.state.screen == .units && !mod.unitTitle.isEmpty && !mod.subjectTitle.isEmpty {
            return mod.subjectTitle
        }
        return nil
    }
}
