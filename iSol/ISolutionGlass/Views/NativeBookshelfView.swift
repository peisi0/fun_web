import SwiftUI

struct NativeBookshelfView: View {
    @Bindable var controller: WebViewController
    @Namespace private var glassNamespace
    @State private var searchText = ""
    @State private var isSearchExpanded = false
    @FocusState private var isSearchFocused: Bool
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var filteredBooks: [BookCardItem] {
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let books = controller.state.bookshelf.books
        guard !q.isEmpty else { return books }
        return books.filter {
            $0.title.lowercased().contains(q) ||
            $0.bookUid.lowercased().contains(q)
        }
    }

    private var gridColumns: [GridItem] {
        let minWidth: CGFloat = (sizeClass == .regular) ? 168 : 145
        return [GridItem(.adaptive(minimum: minWidth, maximum: 220), spacing: 18)]
    }

    var body: some View {
        ZStack(alignment: .top) {
            Color(.systemGroupedBackground)
                .ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Spacer(minLength: 62)

                    if let lastRead = controller.settings.lastRead,
                       let matchingBook = findMatchingBook(for: lastRead) {
                        continueReadingCard(lastRead: lastRead, book: matchingBook)
                    }

                    filterStrip

                    if filteredBooks.isEmpty {
                        emptyBookshelfState
                    } else if controller.state.bookshelf.isListView {
                        listBooksLayout
                    } else {
                        gridBooksLayout
                    }
                }
                .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                .padding(.bottom, 36)
            }
            .scrollIndicators(.hidden)

            floatingTopBar
        }
    }

    private var floatingTopBar: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(spacing: 10) {
                if isSearchExpanded {
                    HStack(spacing: 8) {
                        Image(systemName: "magnifyingglass")
                            .foregroundStyle(.secondary)
                        TextField("搜尋書名或教材編號…", text: $searchText)
                            .focused($isSearchFocused)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .submitLabel(.search)

                        if !searchText.isEmpty {
                            Button {
                                searchText = ""
                            } label: {
                                Image(systemName: "xmark.circle.fill")
                                    .foregroundStyle(.secondary)
                            }
                            .buttonStyle(.plain)
                        }

                        Button("取消") {
                            searchText = ""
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
                    .glassEffectID("search", in: glassNamespace)
                } else {
                    HStack(spacing: 8) {
                        Image(systemName: "books.vertical.fill")
                            .foregroundStyle(Color.accentColor)
                        Text("書架")
                            .font(.headline.bold())
                        if !controller.state.bookshelf.books.isEmpty {
                            Text("\(controller.state.bookshelf.books.count)")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(Color.primary.opacity(0.08), in: Capsule())
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .glassEffect(.regular, in: .capsule)
                    .glassEffectID("title", in: glassNamespace)

                    Spacer(minLength: 4)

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
                        .glassEffectID("search", in: glassNamespace)
                        .accessibilityLabel("搜尋")

                        Button {
                            controller.clickDashboard("#Dashboard-listview")
                        } label: {
                            Image(systemName: controller.state.bookshelf.isListView ? "square.grid.2x2" : "list.bullet")
                                .font(.body.weight(.medium))
                                .frame(width: 22, height: 22)
                        }
                        .buttonStyle(.glass)
                        .accessibilityLabel("切換檢視")

                        accountMenu
                    }
                }
            }
            .padding(.horizontal, sizeClass == .regular ? 24 : 14)
            .padding(.top, 6)
            .animation(.spring(response: 0.34, dampingFraction: 0.85), value: isSearchExpanded)
        }
    }

    private var accountMenu: some View {
        Menu {
            Button {
                controller.showRawWebView = true
                controller.clickDashboard("#Dashboard-addnew")
            } label: {
                Label("啟動編號", systemImage: "plus.circle")
            }

            Button {
                controller.showRawWebView = true
                controller.clickDashboard("#Dashboard-myaccount")
            } label: {
                Label("我的檔案", systemImage: "person.crop.circle")
            }

            Button {
                controller.showRawWebView = true
                controller.clickDashboard("#Dashboard-setting")
            } label: {
                Label("網站設定", systemImage: "globe")
            }

            Button {
                controller.showRawWebView = true
                controller.clickDashboard("#Dashboard-faq")
            } label: {
                Label("使用指南", systemImage: "questionmark.circle")
            }

            Divider()

            Button {
                controller.showRawWebView = true
            } label: {
                Label("切換至網頁書架", systemImage: "macwindow")
            }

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
            Image(systemName: "person.crop.circle")
                .font(.body.weight(.medium))
                .frame(width: 22, height: 22)
        }
        .buttonStyle(.glass)
        .accessibilityLabel("帳號與設定")
    }

    private func continueReadingCard(lastRead: LastReadRecord, book: BookCardItem) -> some View {
        Button {
            controller.openBook(book)
        } label: {
            HStack(spacing: 14) {
                AuthenticatedCoverImage(urlString: lastRead.coverURL.isEmpty ? book.coverURL : lastRead.coverURL) {
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .fill(Color.accentColor.opacity(0.18))
                        .overlay(
                            Image(systemName: "book.closed.fill")
                                .foregroundStyle(Color.accentColor)
                        )
                }
                .frame(width: 58, height: 78)
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                .shadow(color: .black.opacity(0.16), radius: 6, y: 3)

                VStack(alignment: .leading, spacing: 4) {
                    Text("繼續閱讀")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.accentColor)
                    Text(lastRead.bookTitle)
                        .font(.headline)
                        .foregroundStyle(.primary)
                        .lineLimit(2)
                    HStack(spacing: 6) {
                        if !lastRead.chapterTitle.isEmpty {
                            Text(lastRead.chapterTitle)
                                .lineLimit(1)
                        }
                        if !lastRead.pageLabel.isEmpty {
                            Text("第 \(lastRead.pageLabel) 頁")
                                .monospacedDigit()
                        }
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }

                Spacer()

                Image(systemName: "chevron.right.circle.fill")
                    .font(.title2)
                    .foregroundStyle(Color.accentColor)
            }
            .padding(14)
            .glassEffect(.regular.interactive(), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    private var filterStrip: some View {
        HStack(spacing: 10) {
            ScrollView(.horizontal, showsIndicators: false) {
                GlassEffectContainer(spacing: 8) {
                    HStack(spacing: 8) {
                        let subjects = controller.state.bookshelf.subjects
                        if subjects.isEmpty {
                            Button {
                                controller.showRawWebView = true
                                controller.clickDashboard("#Dashboard-subject")
                            } label: {
                                Label(
                                    controller.state.bookshelf.currentSubject.isEmpty ? "科目" : controller.state.bookshelf.currentSubject,
                                    systemImage: "line.3.horizontal.decrease"
                                )
                                .font(.subheadline.weight(.medium))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                            }
                            .buttonStyle(.glass)
                        } else {
                            ForEach(subjects) { subject in
                                let isSelected = subject.label == controller.state.bookshelf.currentSubject ||
                                    subject.id == controller.state.bookshelf.currentSubjectFilter
                                Button {
                                    controller.selectFilter(kind: "subject", filterId: subject.id)
                                } label: {
                                    Text(subject.label)
                                        .font(.subheadline.weight(isSelected ? .semibold : .medium))
                                        .padding(.horizontal, 14)
                                        .padding(.vertical, 7)
                                }
                                .buttonStyle(.plain)
                                .glassEffect(
                                    isSelected ? .regular.tint(.accentColor).interactive() : .regular.interactive(),
                                    in: .capsule
                                )
                            }
                        }
                    }
                    .padding(.vertical, 2)
                }
            }

            if !controller.state.bookshelf.grades.isEmpty {
                Menu {
                    ForEach(controller.state.bookshelf.grades) { grade in
                        Button {
                            controller.selectFilter(kind: "grade", filterId: grade.id)
                        } label: {
                            HStack {
                                Text(grade.label)
                                if grade.label == controller.state.bookshelf.currentGrade {
                                    Image(systemName: "checkmark")
                                }
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 4) {
                        Text(controller.state.bookshelf.currentGrade.isEmpty ? "年級" : controller.state.bookshelf.currentGrade)
                            .font(.subheadline.weight(.medium))
                        Image(systemName: "chevron.down")
                            .font(.caption2.weight(.bold))
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                }
                .buttonStyle(.glass)
            }
        }
    }

    private var gridBooksLayout: some View {
        LazyVGrid(columns: gridColumns, spacing: 20) {
            ForEach(filteredBooks) { book in
                Button {
                    controller.openBook(book)
                } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        ZStack(alignment: .leading) {
                            AuthenticatedCoverImage(urlString: book.coverURL, contentMode: .fill) {
                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                    .fill(
                                        LinearGradient(
                                            colors: [Color.accentColor.opacity(0.28), Color.blue.opacity(0.20)],
                                            startPoint: .topLeading,
                                            endPoint: .bottomTrailing
                                        )
                                    )
                                    .overlay(
                                        Image(systemName: "book.closed.fill")
                                            .font(.largeTitle)
                                            .foregroundStyle(.white.opacity(0.85))
                                    )
                            }
                            .aspectRatio(0.72, contentMode: .fit)
                            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))

                            // Subtle Apple Books spine sheen
                            LinearGradient(
                                colors: [.black.opacity(0.18), .white.opacity(0.20), .clear],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                            .frame(width: 10)
                            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                        .overlay(
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .strokeBorder(.white.opacity(0.25), lineWidth: 0.7)
                        )
                        .shadow(color: .black.opacity(0.16), radius: 12, y: 6)

                        Text(book.title)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.primary)
                            .lineLimit(2)
                            .multilineTextAlignment(.leading)
                    }
                }
                .buttonStyle(BookCardPressStyle())
            }
        }
    }

    private var listBooksLayout: some View {
        LazyVStack(spacing: 12) {
            ForEach(filteredBooks) { book in
                Button {
                    controller.openBook(book)
                } label: {
                    HStack(spacing: 14) {
                        AuthenticatedCoverImage(urlString: book.coverURL) {
                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                .fill(Color.accentColor.opacity(0.2))
                                .overlay(Image(systemName: "book.closed.fill"))
                        }
                        .frame(width: 56, height: 78)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .shadow(color: .black.opacity(0.14), radius: 6, y: 3)

                        VStack(alignment: .leading, spacing: 4) {
                            Text(book.title)
                                .font(.headline)
                                .foregroundStyle(.primary)
                            if !controller.state.bookshelf.currentSubject.isEmpty {
                                Text(controller.state.bookshelf.currentSubject)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }

                        Spacer()

                        Image(systemName: "chevron.right")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.tertiary)
                    }
                    .padding(12)
                    .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .strokeBorder(.white.opacity(0.25), lineWidth: 0.6)
                    )
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var emptyBookshelfState: some View {
        VStack(spacing: 12) {
            Image(systemName: "books.vertical")
                .font(.system(size: 40))
                .foregroundStyle(.secondary)
            Text(searchText.isEmpty ? "此分類暫無電子課本" : "找不到符合「\(searchText)」的課本")
                .font(.headline)
            Text("您可以切換上方科目／年級篩選，或在選單中點擊「啟動編號」。")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 60)
    }

    private func findMatchingBook(for record: LastReadRecord) -> BookCardItem? {
        if let byId = controller.state.bookshelf.books.first(where: { $0.id == record.bookId && !record.bookId.isEmpty }) {
            return byId
        }
        if let byCover = controller.state.bookshelf.books.first(where: { $0.coverURL == record.coverURL && !record.coverURL.isEmpty }) {
            return byCover
        }
        return controller.state.bookshelf.books.first
    }
}

private struct BookCardPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1.0)
            .animation(.spring(response: 0.24, dampingFraction: 0.78), value: configuration.isPressed)
    }
}
