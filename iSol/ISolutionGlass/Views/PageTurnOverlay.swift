import SwiftUI
import UIKit

struct PageTurnOverlay: View {
    let transition: PageTurnTransition
    let onComplete: () -> Void

    @State private var progress: CGFloat = 0

    var body: some View {
        GeometryReader { geo in
            ZStack {
                switch transition.style {
                case .paperCurl:
                    if transition.isSpread {
                        spreadPaperCurl(size: geo.size)
                    } else {
                        singlePaperCurl(size: geo.size)
                    }
                case .slide:
                    slideTransition(size: geo.size)
                case .none:
                    EmptyView()
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .task(id: transition.id) {
            progress = 0
            withAnimation(.timingCurve(0.22, 0.86, 0.34, 1.0, duration: 0.42)) {
                progress = 1
            }
            try? await Task.sleep(for: .milliseconds(430))
            onComplete()
        }
    }

    @ViewBuilder
    private func spreadPaperCurl(size: CGSize) -> some View {
        let halfWidth = size.width / 2
        if transition.direction == .next {
            // Flip the right page over the center spine toward the left
            if let rightHalf = cropHalf(transition.snapshot, side: .right) {
                HStack(spacing: 0) {
                    Spacer(minLength: 0)
                        .frame(width: halfWidth)
                    Image(uiImage: rightHalf)
                        .resizable()
                        .frame(width: halfWidth, height: size.height)
                        .overlay(
                            LinearGradient(
                                colors: [.black.opacity(0.28 * sinProgress), .clear],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .shadow(color: .black.opacity(0.32 * sinProgress), radius: 22, x: -12, y: 0)
                        .rotation3DEffect(
                            .degrees(-176 * progress),
                            axis: (x: 0, y: 1, z: 0),
                            anchor: .leading,
                            perspective: 0.36
                        )
                        .opacity(progress > 0.92 ? Double(1 - (progress - 0.92) / 0.08) : 1)
                }
            }
        } else {
            // Flip the left page over the center spine toward the right
            if let leftHalf = cropHalf(transition.snapshot, side: .left) {
                HStack(spacing: 0) {
                    Image(uiImage: leftHalf)
                        .resizable()
                        .frame(width: halfWidth, height: size.height)
                        .overlay(
                            LinearGradient(
                                colors: [.clear, .black.opacity(0.28 * sinProgress)],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .shadow(color: .black.opacity(0.32 * sinProgress), radius: 22, x: 12, y: 0)
                        .rotation3DEffect(
                            .degrees(176 * progress),
                            axis: (x: 0, y: 1, z: 0),
                            anchor: .trailing,
                            perspective: 0.36
                        )
                        .opacity(progress > 0.92 ? Double(1 - (progress - 0.92) / 0.08) : 1)
                    Spacer(minLength: 0)
                        .frame(width: halfWidth)
                }
            }
        }
    }

    @ViewBuilder
    private func singlePaperCurl(size: CGSize) -> some View {
        let isNext = (transition.direction == .next)
        let angle = isNext ? (-108.0 * progress) : (-108.0 * (1.0 - progress))
        let alpha = isNext
            ? Double(max(0, 1.0 - progress * 0.95))
            : Double(max(0, (1.0 - progress) * 0.85))

        Image(uiImage: transition.snapshot)
            .resizable()
            .frame(width: size.width, height: size.height)
            .overlay(
                LinearGradient(
                    colors: [
                        .black.opacity(0.24 * sinProgress),
                        .white.opacity(0.14 * sinProgress),
                        .black.opacity(0.18 * sinProgress)
                    ],
                    startPoint: .leading,
                    endPoint: .trailing
                )
            )
            .shadow(color: .black.opacity(0.34 * sinProgress), radius: 24, x: isNext ? -14 : 14, y: 0)
            .rotation3DEffect(
                .degrees(angle),
                axis: (x: 0, y: 1, z: 0),
                anchor: .leading,
                perspective: 0.42
            )
            .opacity(alpha)
    }

    private func slideTransition(size: CGSize) -> some View {
        let offsetX = (transition.direction == .next ? -size.width : size.width) * progress
        return Image(uiImage: transition.snapshot)
            .resizable()
            .frame(width: size.width, height: size.height)
            .shadow(color: .black.opacity(0.22), radius: 18, x: transition.direction == .next ? 12 : -12)
            .offset(x: offsetX)
            .opacity(Double(max(0, 1.0 - progress * 0.3)))
    }

    private var sinProgress: Double {
        sin(Double(progress) * .pi)
    }

    private enum HalfSide {
        case left
        case right
    }

    private func cropHalf(_ image: UIImage, side: HalfSide) -> UIImage? {
        guard let cg = image.cgImage else { return nil }
        let width = cg.width
        let height = cg.height
        let halfW = width / 2
        let rect = CGRect(
            x: side == .left ? 0 : halfW,
            y: 0,
            width: halfW,
            height: height
        )
        guard let cropped = cg.cropping(to: rect) else { return nil }
        return UIImage(cgImage: cropped, scale: image.scale, orientation: image.imageOrientation)
    }
}
