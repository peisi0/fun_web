import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let size = 1024
let width = size
let height = size
let colorSpace = CGColorSpaceCreateDeviceRGB()

guard let ctx = CGContext(
    data: nil,
    width: width,
    height: height,
    bitsPerComponent: 8,
    bytesPerRow: width * 4,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else {
    fatalError("Failed to create CGContext")
}

// 1. Deep Oxford Navy -> Teal -> Emerald radial/linear background
let bgColors = [
    CGColor(red: 0.05, green: 0.14, blue: 0.27, alpha: 1.0),
    CGColor(red: 0.09, green: 0.35, blue: 0.39, alpha: 1.0),
    CGColor(red: 0.20, green: 0.66, blue: 0.45, alpha: 1.0)
] as CFArray
let bgLocations: [CGFloat] = [0.0, 0.52, 1.0]
if let bgGradient = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: bgLocations) {
    ctx.drawLinearGradient(
        bgGradient,
        start: CGPoint(x: 0, y: CGFloat(height)),
        end: CGPoint(x: CGFloat(width), y: 0),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
}

// Soft ambient luminous orbs for depth behind glass
func drawGlow(center: CGPoint, radius: CGFloat, color: CGColor) {
    let colors = [color, CGColor(red: 1, green: 1, blue: 1, alpha: 0)] as CFArray
    if let grad = CGGradient(colorsSpace: colorSpace, colors: colors, locations: [0.0, 1.0]) {
        ctx.drawRadialGradient(grad, startCenter: center, startRadius: 0, endCenter: center, endRadius: radius, options: [])
    }
}

drawGlow(center: CGPoint(x: 240, y: 800), radius: 420, color: CGColor(red: 0.35, green: 0.92, blue: 0.66, alpha: 0.42))
drawGlow(center: CGPoint(x: 800, y: 260), radius: 380, color: CGColor(red: 0.25, green: 0.62, blue: 0.98, alpha: 0.35))

// 2. Frosted Liquid Glass Open Book card
func roundedPath(_ rect: CGRect, radius: CGFloat) -> CGPath {
    CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
}

// Back subtle glass shadow plate
ctx.saveGState()
let backRect = CGRect(x: 170, y: 215, width: 684, height: 594)
let backPath = roundedPath(backRect, radius: 112)
ctx.addPath(backPath)
ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 0.14))
ctx.fillPath()
ctx.restoreGState()

// Left & Right translucent book leaves
func drawGlassLeaf(rect: CGRect, radius: CGFloat, topAlpha: CGFloat, bottomAlpha: CGFloat) {
    ctx.saveGState()
    let path = roundedPath(rect, radius: radius)
    ctx.addPath(path)
    ctx.clip()
    let colors = [
        CGColor(red: 1, green: 1, blue: 1, alpha: topAlpha),
        CGColor(red: 0.88, green: 0.97, blue: 0.94, alpha: bottomAlpha)
    ] as CFArray
    if let grad = CGGradient(colorsSpace: colorSpace, colors: colors, locations: [0.0, 1.0]) {
        ctx.drawLinearGradient(
            grad,
            start: CGPoint(x: rect.minX, y: rect.maxY),
            end: CGPoint(x: rect.maxX, y: rect.minY),
            options: []
        )
    }
    ctx.restoreGState()

    // Specular rim highlight
    ctx.saveGState()
    ctx.addPath(path)
    ctx.setStrokeColor(CGColor(red: 1, green: 1, blue: 1, alpha: 0.58))
    ctx.setLineWidth(5)
    ctx.strokePath()
    ctx.restoreGState()
}

let leftPage = CGRect(x: 198, y: 255, width: 304, height: 514)
let rightPage = CGRect(x: 522, y: 255, width: 304, height: 514)
drawGlassLeaf(rect: leftPage, radius: 64, topAlpha: 0.42, bottomAlpha: 0.18)
drawGlassLeaf(rect: rightPage, radius: 64, topAlpha: 0.48, bottomAlpha: 0.22)

// Subtle text lines on right leaf
ctx.saveGState()
ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 0.48))
for i in 0..<4 {
    let lineY = 580 - CGFloat(i) * 56
    let lineW: CGFloat = (i == 3) ? 120 : 184
    let lineRect = CGRect(x: 576, y: lineY, width: lineW, height: 18)
    ctx.addPath(roundedPath(lineRect, radius: 9))
    ctx.fillPath()
}
ctx.restoreGState()

// Center glass spine capsule
let spineRect = CGRect(x: 492, y: 242, width: 40, height: 540)
ctx.saveGState()
ctx.addPath(roundedPath(spineRect, radius: 20))
ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 0.30))
ctx.fillPath()
ctx.restoreGState()

// 3. Clean luminous "i" emblem on left page
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -8), blur: 24, color: CGColor(red: 0.04, green: 0.15, blue: 0.14, alpha: 0.28))
ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 0.96))
let dotRect = CGRect(x: 320, y: 605, width: 64, height: 64)
ctx.fillEllipse(in: dotRect)
let stemRect = CGRect(x: 323, y: 375, width: 58, height: 196)
ctx.addPath(roundedPath(stemRect, radius: 29))
ctx.fillPath()
ctx.restoreGState()

guard let image = ctx.makeImage() else {
    fatalError("Failed to create CGImage")
}

let outPath = "/Users/vviikkaa/Documents/ISol/ISolutionGlass/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png"
let outURL = URL(fileURLWithPath: outPath)
guard let dest = CGImageDestinationCreateWithURL(outURL as CFURL, UTType.png.identifier as CFString, 1, nil) else {
    fatalError("Failed to create image destination")
}
CGImageDestinationAddImage(dest, image, nil)
if !CGImageDestinationFinalize(dest) {
    fatalError("Failed to write PNG")
}
print("Generated icon at \(outPath)")
