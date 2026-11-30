import SwiftUI

struct ReaderAppearanceSheet: View {
    @Bindable var controller: WebViewController
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("閱讀亮度微調") {
                    HStack(spacing: 12) {
                        Image(systemName: "sun.min")
                            .foregroundStyle(.secondary)
                        Slider(
                            value: Binding(
                                get: { 1.0 - controller.settings.readerDimAmount },
                                set: { controller.settings.readerDimAmount = max(0, min(0.45, 1.0 - $0)) }
                            ),
                            in: 0.55...1.0
                        )
                        Image(systemName: "sun.max.fill")
                            .foregroundStyle(.amberOrAccent)
                    }
                    .padding(.vertical, 4)
                }

                Section("紙張與護眼主題") {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        ForEach(ReadingTheme.allCases) { theme in
                            themeCard(theme)
                        }
                    }
                    .padding(.vertical, 4)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 6, leading: 4, bottom: 6, trailing: 4))
                }

                Section("頁面版式與翻頁") {
                    Picker("版面顯示", selection: Binding(
                        get: { controller.state.reader.isSpread },
                        set: { controller.setSpreadMode($0) }
                    )) {
                        Text("單頁").tag(false)
                        Text("雙頁對開").tag(true)
                    }
                    .pickerStyle(.segmented)

                    Toggle(isOn: Binding(
                        get: { controller.settings.autoSpreadByOrientation },
                        set: { controller.settings.autoSpreadByOrientation = $0 }
                    )) {
                        Label("橫屏雙頁・豎屏單頁（自動）", systemImage: "ipad.landscape")
                    }

                    Picker(selection: Binding(
                        get: { controller.settings.pageTurnStyle },
                        set: { controller.settings.pageTurnStyle = $0 }
                    )) {
                        ForEach(PageTurnStyle.allCases) { style in
                            Label(style.title, systemImage: style.systemImage).tag(style)
                        }
                    } label: {
                        Label("翻頁動畫", systemImage: "book.pages")
                    }

                    Picker(selection: Binding(
                        get: { controller.settings.edgeButtonStyle },
                        set: { controller.settings.edgeButtonStyle = $0 }
                    )) {
                        ForEach(EdgeButtonStyle.allCases) { style in
                            Text(style.title).tag(style)
                        }
                    } label: {
                        Label("左右翻頁鍵透明度", systemImage: "chevron.left.chevron.right")
                    }
                }

                Section {
                    Button {
                        dismiss()
                        controller.showSettingsSheet = true
                    } label: {
                        Label("開啟完整系統設定", systemImage: "gearshape")
                    }
                }
            }
            .navigationTitle("閱讀外觀")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") {
                        dismiss()
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func themeCard(_ theme: ReadingTheme) -> some View {
        let selected = controller.settings.readingTheme == theme
        Button {
            controller.settings.readingTheme = theme
            controller.applySettings()
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Image(systemName: theme.systemImage)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(selected ? Color.accentColor : .primary)
                    Spacer()
                    if selected {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(Color.accentColor)
                    }
                }
                Text(theme.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(theme == .smartDark ? .white : .primary)
                Text(theme.subtitle)
                    .font(.caption2)
                    .foregroundStyle(theme == .smartDark ? .white.opacity(0.75) : .secondary)
                    .lineLimit(2)
            }
            .padding(12)
            .frame(maxWidth: .infinity, minHeight: 92, alignment: .topLeading)
            .background(themePreviewBackground(theme), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(selected ? Color.accentColor : Color.primary.opacity(0.12), lineWidth: selected ? 2 : 1)
            )
        }
        .buttonStyle(.plain)
    }

    private func themePreviewBackground(_ theme: ReadingTheme) -> Color {
        switch theme {
        case .original: return Color(.secondarySystemGroupedBackground)
        case .warmPaper: return Color(red: 0.97, green: 0.93, blue: 0.84)
        case .lowLight: return Color(red: 0.80, green: 0.82, blue: 0.85)
        case .smartDark: return Color(red: 0.14, green: 0.16, blue: 0.19)
        }
    }
}

private extension ShapeStyle where Self == Color {
    static var amberOrAccent: Color {
        Color.orange
    }
}
