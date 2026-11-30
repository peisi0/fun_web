import SwiftUI

struct NativeLoginView: View {
    @Bindable var controller: WebViewController
    @State private var username = ""
    @State private var password = ""
    @State private var isPasswordVisible = false
    @FocusState private var focusedField: Field?

    private enum Field {
        case username
        case password
    }

    var body: some View {
        ZStack {
            ambientBackdrop

            ScrollView {
                VStack(spacing: 28) {
                    Spacer(minLength: 36)

                    brandHeader

                    loginCard
                        .frame(maxWidth: 420)

                    Spacer(minLength: 24)
                }
                .padding(.horizontal, 24)
                .frame(maxWidth: .infinity, minHeight: 560)
            }
            .scrollIndicators(.hidden)

            VStack {
                HStack {
                    Spacer()
                    GlassEffectContainer(spacing: 8) {
                        HStack(spacing: 8) {
                            Button {
                                controller.showRawWebView = true
                            } label: {
                                Image(systemName: "globe")
                                    .font(.subheadline.weight(.semibold))
                                    .frame(width: 22, height: 22)
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel("切換至網頁登入")

                            Button {
                                controller.showSettingsSheet = true
                            } label: {
                                Image(systemName: "gearshape")
                                    .font(.subheadline.weight(.semibold))
                                    .frame(width: 22, height: 22)
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel("設定")
                        }
                    }
                    .padding(.trailing, 16)
                    .padding(.top, 8)
                }
                Spacer()
            }
        }
        .onAppear {
            syncSavedUsername()
        }
        .onChange(of: controller.state.login.savedUsername) { _, newValue in
            if username.isEmpty && !newValue.isEmpty {
                username = newValue
            }
        }
    }

    private var ambientBackdrop: some View {
        ZStack {
            LinearGradient(
                colors: [
                    Color(red: 0.05, green: 0.14, blue: 0.27),
                    Color(red: 0.09, green: 0.34, blue: 0.39),
                    Color(red: 0.18, green: 0.62, blue: 0.44)
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            Circle()
                .fill(Color(red: 0.32, green: 0.88, blue: 0.65).opacity(0.28))
                .frame(width: 380, height: 380)
                .blur(radius: 90)
                .offset(x: -130, y: -220)

            Circle()
                .fill(Color(red: 0.25, green: 0.60, blue: 0.98).opacity(0.26))
                .frame(width: 340, height: 340)
                .blur(radius: 90)
                .offset(x: 150, y: 200)
        }
    }

    private var brandHeader: some View {
        VStack(spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .fill(.ultraThinMaterial)
                    .frame(width: 78, height: 78)
                    .overlay(
                        RoundedRectangle(cornerRadius: 24, style: .continuous)
                            .strokeBorder(.white.opacity(0.45), lineWidth: 1)
                    )
                Image(systemName: "book.closed.fill")
                    .font(.system(size: 34, weight: .semibold))
                    .foregroundStyle(.white)
            }
            .shadow(color: .black.opacity(0.18), radius: 18, y: 10)

            Text("Oxford iSolution")
                .font(.title.bold())
                .foregroundStyle(.white)

            Text("牛津大學出版社 · Apple Liquid Glass 閱讀器")
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.78))
        }
    }

    private var loginCard: some View {
        VStack(spacing: 16) {
            HStack(spacing: 10) {
                Image(systemName: "person.fill")
                    .foregroundStyle(.secondary)
                    .frame(width: 22)
                TextField("登入名稱（電郵或學生編號）", text: $username)
                    .textContentType(.username)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .focused($focusedField, equals: .username)
                    .submitLabel(.next)
                    .onSubmit {
                        focusedField = .password
                    }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(.white.opacity(0.25), lineWidth: 0.8)
            )

            HStack(spacing: 10) {
                Image(systemName: "lock.fill")
                    .foregroundStyle(.secondary)
                    .frame(width: 22)
                Group {
                    if isPasswordVisible {
                        TextField("密碼", text: $password)
                    } else {
                        SecureField("密碼", text: $password)
                    }
                }
                .textContentType(.password)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($focusedField, equals: .password)
                .submitLabel(.go)
                .onSubmit(performLogin)

                Button {
                    isPasswordVisible.toggle()
                } label: {
                    Image(systemName: isPasswordVisible ? "eye.slash" : "eye")
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(.white.opacity(0.25), lineWidth: 0.8)
            )

            Button(action: performLogin) {
                HStack(spacing: 8) {
                    if controller.isSubmittingLogin {
                        ProgressView()
                            .tint(.white)
                    } else {
                        Image(systemName: "arrow.right.circle.fill")
                            .font(.body.weight(.semibold))
                    }
                    Text(controller.isSubmittingLogin ? "正在登入…" : "登入書架")
                        .font(.headline)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
            }
            .buttonStyle(.glassProminent)
            .tint(.accentColor)
            .disabled(username.trimmingCharacters(in: .whitespaces).isEmpty || password.isEmpty || controller.isSubmittingLogin)
            .padding(.top, 4)

            HStack {
                Button("忘記密碼") {
                    controller.triggerForgotPassword()
                }
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)

                Spacer()

                Button("使用網頁登入") {
                    controller.showRawWebView = true
                }
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
            }
            .padding(.top, 2)
        }
        .padding(22)
        .glassEffect(.regular, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
        .shadow(color: .black.opacity(0.22), radius: 28, y: 14)
    }

    private func syncSavedUsername() {
        let saved = controller.state.login.savedUsername
        if username.isEmpty && !saved.isEmpty {
            username = saved
        }
    }

    private func performLogin() {
        focusedField = nil
        let trimmedUser = username.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedUser.isEmpty, !password.isEmpty else { return }
        controller.submitLogin(username: trimmedUser, password: password)
    }
}
