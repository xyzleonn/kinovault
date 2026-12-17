import AppKit
import Foundation

guard CommandLine.arguments.count >= 2 else {
    fputs("Usage: render-minimal-icon.swift <outputPng> [opaquePng] [transparentPng]\n", stderr)
    exit(1)
}

let outputPath = CommandLine.arguments[1]
let size: CGFloat = 1024

guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: Int(size),
    pixelsHigh: Int(size),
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

rep.size = NSSize(width: size, height: size)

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

let colorSpace = CGColorSpaceCreateDeviceRGB()

// 1. Subtle deep obsidian vertical gradient (#0B0E14 bottom -> #171D28 top)
let bgColors = [
    NSColor(calibratedRed: 0.043, green: 0.055, blue: 0.078, alpha: 1.0).cgColor,
    NSColor(calibratedRed: 0.090, green: 0.114, blue: 0.157, alpha: 1.0).cgColor,
] as CFArray

if let bgGrad = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0]) {
    cg.drawLinearGradient(
        bgGrad,
        start: CGPoint(x: size / 2, y: 0),
        end: CGPoint(x: size / 2, y: size),
        options: []
    )
}

// 2. Barely perceptible center radial depth glow
let glowColors = [
    NSColor(calibratedWhite: 1.0, alpha: 0.035).cgColor,
    NSColor(calibratedWhite: 1.0, alpha: 0.0).cgColor,
] as CFArray

if let glow = CGGradient(colorsSpace: colorSpace, colors: glowColors, locations: [0.0, 1.0]) {
    cg.drawRadialGradient(
        glow,
        startCenter: CGPoint(x: size / 2, y: size / 2),
        startRadius: 0,
        endCenter: CGPoint(x: size / 2, y: size / 2),
        endRadius: 420,
        options: []
    )
}

// 3. Three ultra-crisp flat signature KinoVault dots (#FF8000, #00E054, #40BCF4)
let dots: [(cx: CGFloat, r: CGFloat, g: CGFloat, b: CGFloat)] = [
    (288, 1.000, 0.502, 0.000), // #FF8000 Orange
    (512, 0.000, 0.878, 0.329), // #00E054 Green
    (736, 0.251, 0.737, 0.957), // #40BCF4 Blue
]

let radius: CGFloat = 84
let cy: CGFloat = 512

for dot in dots {
    let dotRect = CGRect(x: dot.cx - radius, y: cy - radius, width: radius * 2, height: radius * 2)
    cg.setFillColor(NSColor(calibratedRed: dot.r, green: dot.g, blue: dot.b, alpha: 1.0).cgColor)
    cg.fillEllipse(in: dotRect)
}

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

// Optional second output without an alpha channel: iOS touch icons must be opaque.
if CommandLine.arguments.count >= 3 {
    guard let image = rep.cgImage,
          let flat = CGContext(
              data: nil, width: Int(size), height: Int(size), bitsPerComponent: 8, bytesPerRow: 0,
              space: colorSpace, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
          )
    else {
        fputs("Failed to create opaque context\n", stderr)
        exit(1)
    }
    flat.draw(image, in: CGRect(x: 0, y: 0, width: size, height: size))
    guard let opaqueImage = flat.makeImage(),
          let opaqueData = NSBitmapImageRep(cgImage: opaqueImage).representation(using: .png, properties: [:])
    else {
        fputs("Failed to encode opaque PNG\n", stderr)
        exit(1)
    }
    do {
        try opaqueData.write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
    } catch {
        fputs("Failed to write opaque PNG: \(error)\n", stderr)
        exit(1)
    }
}

// Optional third output with transparent background: iOS 18+/26 Web Clips adapt
// to Dark/Clear/Tinted Home Screen styles only when the background is transparent.
if CommandLine.arguments.count >= 4 {
    guard let transRep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: Int(size),
        pixelsHigh: Int(size),
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else {
        fputs("Failed to create transparent bitmap representation\n", stderr)
        exit(1)
    }
    transRep.size = NSSize(width: size, height: size)
    guard let transCtx = NSGraphicsContext(bitmapImageRep: transRep) else {
        fputs("Failed to create transparent graphics context\n", stderr)
        exit(1)
    }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = transCtx
    let tcg = transCtx.cgContext
    tcg.interpolationQuality = .high
    tcg.setShouldAntialias(true)
    tcg.setAllowsAntialiasing(true)
    tcg.clear(CGRect(x: 0, y: 0, width: size, height: size))
    for dot in dots {
        let dotRect = CGRect(x: dot.cx - radius, y: cy - radius, width: radius * 2, height: radius * 2)
        tcg.setFillColor(NSColor(calibratedRed: dot.r, green: dot.g, blue: dot.b, alpha: 1.0).cgColor)
        tcg.fillEllipse(in: dotRect)
    }
    NSGraphicsContext.restoreGraphicsState()
    guard let transData = transRep.representation(using: .png, properties: [:]) else {
        fputs("Failed to encode transparent PNG\n", stderr)
        exit(1)
    }
    do {
        try transData.write(to: URL(fileURLWithPath: CommandLine.arguments[3]))
    } catch {
        fputs("Failed to write transparent PNG: \(error)\n", stderr)
        exit(1)
    }
}

