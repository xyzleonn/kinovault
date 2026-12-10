import AppKit
import Foundation

guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: compose-mac-icon.swift <inputPng> <outputPng>\n", stderr)
    exit(1)
}

let inputPath = CommandLine.arguments[1]
let outputPath = CommandLine.arguments[2]

guard let srcImage = NSImage(contentsOfFile: inputPath) else {
    fputs("Failed to load input image: \(inputPath)\n", stderr)
    exit(1)
}

let canvasSize: CGFloat = 1024
let iconInset: CGFloat = 100 // 824x824 squircle matching Apple HIG macOS icon grid
let iconSide = canvasSize - iconInset * 2
let rect = CGRect(x: iconInset, y: iconInset, width: iconSide, height: iconSide)

/// Builds an authentic Apple continuous superellipse squircle path inside `rect`.
func makeAppleSquirclePath(in rect: CGRect, exponent n: CGFloat = 4.6, steps: Int = 360) -> CGPath {
    let path = CGMutablePath()
    let a = rect.width / 2.0
    let b = rect.height / 2.0
    let cx = rect.midX
    let cy = rect.midY
    let invN = 2.0 / n

    for i in 0..<steps {
        let theta = (CGFloat(i) / CGFloat(steps)) * 2.0 * .pi
        let cosT = cos(theta)
        let sinT = sin(theta)
        let x = cx + a * copysign(pow(abs(cosT), invN), cosT)
        let y = cy + b * copysign(pow(abs(sinT), invN), sinT)
        if i == 0 {
            path.move(to: CGPoint(x: x, y: y))
        } else {
            path.addLine(to: CGPoint(x: x, y: y))
        }
    }
    path.closeSubpath()
    return path
}

guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: Int(canvasSize),
    pixelsHigh: Int(canvasSize),
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
) else {
    fputs("Failed to create bitmap representation\n", stderr)
    exit(1)
}

rep.size = NSSize(width: canvasSize, height: canvasSize)

guard let nsCtx = NSGraphicsContext(bitmapImageRep: rep) else {
    fputs("Failed to create graphics context\n", stderr)
    exit(1)
}

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = nsCtx
let cg = nsCtx.cgContext
cg.interpolationQuality = .high
cg.setShouldAntialias(true)
cg.setAllowsAntialiasing(true)

// Clear transparent canvas
cg.clear(CGRect(x: 0, y: 0, width: canvasSize, height: canvasSize))

let squircle = makeAppleSquirclePath(in: rect)

// 1. Soft macOS Dock drop shadow beneath the squircle
cg.saveGState()
cg.setShadow(
    offset: CGSize(width: 0, height: -14),
    blur: 24,
    color: NSColor(calibratedWhite: 0, alpha: 0.36).cgColor
)
cg.addPath(squircle)
cg.setFillColor(NSColor(calibratedRed: 0.06, green: 0.09, blue: 0.14, alpha: 1.0).cgColor)
cg.fillPath()
cg.restoreGState()

// 2. Clip to squircle and aspect-fill source artwork inside (100, 100, 824, 824)
cg.saveGState()
cg.addPath(squircle)
cg.clip()

let srcSize = srcImage.size
let scale = max(rect.width / max(srcSize.width, 1), rect.height / max(srcSize.height, 1))
let drawW = srcSize.width * scale
let drawH = srcSize.height * scale
let drawRect = CGRect(
    x: rect.midX - drawW / 2.0,
    y: rect.midY - drawH / 2.0,
    width: drawW,
    height: drawH
)

srcImage.draw(
    in: drawRect,
    from: CGRect(origin: .zero, size: srcSize),
    operation: .sourceOver,
    fraction: 1.0
)

// 3. Subtle top-lit macOS Liquid Glass inner bevel rim clipped inside the squircle
cg.saveGState()
cg.addPath(squircle)
cg.setLineWidth(5.0) // 2.5px visible inside clip
cg.replacePathWithStrokedPath()
cg.clip()

if let colorSpace = CGColorSpace(name: CGColorSpace.sRGB),
   let rimGradient = CGGradient(
       colorsSpace: colorSpace,
       colors: [
           NSColor(calibratedWhite: 1.0, alpha: 0.44).cgColor,
           NSColor(calibratedWhite: 1.0, alpha: 0.14).cgColor,
       ] as CFArray,
       locations: [0.0, 1.0]
   ) {
    cg.drawLinearGradient(
        rimGradient,
        start: CGPoint(x: rect.midX, y: rect.maxY),
        end: CGPoint(x: rect.midX, y: rect.minY),
        options: []
    )
}
cg.restoreGState()
cg.restoreGState()

NSGraphicsContext.restoreGraphicsState()

guard let pngData = rep.representation(using: .png, properties: [:]) else {
    fputs("Failed to encode PNG\n", stderr)
    exit(1)
}

do {
    try pngData.write(to: URL(fileURLWithPath: outputPath))
} catch {
    fputs("Failed to write output PNG: \(error)\n", stderr)
    exit(1)
}
