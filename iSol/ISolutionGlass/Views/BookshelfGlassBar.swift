import SwiftUI

struct BookshelfGlassBar: View {
    @Bindable var controller: WebViewController
    @Namespace private var glassNamespace
    @State private var isSearchExpanded = false
    @FocusState private var isSearchFocused: Bool
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(spacing: 10) {
                if isSearchExpanded {
                    searchBar
                        .glassEffectID("search", in: glassNamespace)
                } else {
                    filterCluster
                        .glassEffectID("filters", in: glassNamespace)

                    Spacer(minLength: 4)

                    actionCluster
                        .glassEffectID("actions", in: glassNamespace)
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 6)
            .animation(.spring(response: 0.34, dampingFraction: 0.84), value: isSearchExpanded)
        }
    }

    private var filterCluster: some View {
        HStack(spacing: 6) {
            Image(systemName: "books.vertical.fill")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.tint)
                .padding(.leading, 4)

            Button {
                controller.clickDashboard("#Dashboard-subject")
            } label: {
                HStack(spacing: 4) {
                    Text(subjectLabel)
                        .lineLimit(1)
                    Image(systemName: "chevron.down")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.secondary)
                }
                .font(.subheadline.weight(.medium))
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
            }
            .buttonStyle(.plain)

            Divider()
                .frame(height: 16)

            Button {
                controller.clickDashboard("#Dashboard-level")
            } label: {
                HStack(spacing: 4) {
                    Text(gradeLabel)
                        .lineLimit(1)
                    Image(systemName: "chevron.down")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.secondary)
                }
                .font(.subheadline.weight(.medium))
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .glassEffect(.regular.interactive(), in: .capsule)
    }

    private var actionCluster: some View {
        HStack(spacing: 8) {
            Button {
                withAnimation {
                    isSearchExpanded = true
                    isSearchFocused = true
                }
            } label: {
                Image(systemName: "magnifyingglass")
                    .font(.body.weight(.medium))
                    .frame(width: 22, height: 22)
            }
            .buttonStyle(.glass)
            .accessibilityLabel("搜尋書架")

            if sizeClass == .regular {
                Button {
                    controller.clickDashboard("#Dashboard-listview")
                } label: {
                    Image(systemName: controller.state.bookshelf.isListView ? "square.grid.2x2" : "list.bullet")
                        .font(.body.weight(.medium))
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("切換檢視模式")
            }

            Menu {
                Button {
                    controller.clickDashboard("#Dashboard-addnew")
                } label: {
                    Label("啟動編號", systemImage: "plus.circle")
                }

                Button {
                    controller.clickDashboard("#Dashboard-listview")
                } label: {
                    Label(
                        controller.state.bookshelf.isListView ? "切換為書架圖示" : "切換為列表檢視",
                        systemImage: controller.state.bookshelf.isListView ? "square.grid.2x2" : "list.bullet"
                    )
                }

                Button {
                    controller.clickDashboard("#Dashboard-myaccount")
                } label: {
                    Label("我的檔案", systemImage: "person.crop.circle")
                }

                Button {
                    controller.clickDashboard("#Dashboard-setting")
                } label: {
                    Label("網站設定", systemImage: "globe")
                }

                Button {
                    controller.clickDashboard("#Dashboard-faq")
                } label: {
                    Label("使用指南", systemImage: "questionmark.circle")
                }

                Divider()

                Button {
                    controller.showSettingsSheet = true
                } label: {
                    Label("外觀與閱讀設定", systemImage: "sparkles")
                }

                Button(role: .destructive) {
                    controller.clickDashboard("#Dashboard-logout")
                } label: {
                    Label("登出帳號", systemImage: "rectangle.portrait.and.arrow.right")
                }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.body.weight(.semibold))
                    .frame(width: 22, height: 22)
            }
            .buttonStyle(.glass)
            .accessibilityLabel("選單")
        }
    }

    private var searchBar: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(.secondary)
            TextField("搜尋書名或關鍵字…", text: Binding(
                get: { controller.bookshelfSearchText },
                set: { controller.filterBooks($0) }
            ))
            .focused($isSearchFocused)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .submitLabel(.search)

            if !controller.bookshelfSearchText.isEmpty {
                Button {
                    controller.filterBooks("")
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
            }

            Button("取消") {
                controller.filterBooks("")
                isSearchFocused = false
                withAnimation {
                    isSearchExpanded = false
                }
            }
            .font(.subheadline.weight(.medium))
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 9)
        .glassEffect(.regular.interactive(), in: .capsule)
    }

    private var subjectLabel: String {
        let value = controller.state.bookshelf.currentSubject
        return value.isEmpty ? "科目" : value
    }

    private var gradeLabel: String {
        let value = controller.state.bookshelf.currentGrade
        return value.isEmpty ? "年級" : value
    }
}
