import AppKit
import Foundation

struct DensitySpec {
    let folder: String
    let launcherPx: Int
    let foregroundPx: Int
}

let specs: [DensitySpec] = [
    DensitySpec(folder: "mipmap-mdpi", launcherPx: 48, foregroundPx: 108),
    DensitySpec(folder: "mipmap-hdpi", launcherPx: 72, foregroundPx: 162),
    DensitySpec(folder: "mipmap-xhdpi", launcherPx: 96, foregroundPx: 216),
    DensitySpec(folder: "mipmap-xxhdpi", launcherPx: 144, foregroundPx: 324),
    DensitySpec(folder: "mipmap-xxxhdpi", launcherPx: 192, foregroundPx: 432),
]

let scriptUrl = URL(fileURLWithPath: CommandLine.arguments[0]).resolvingSymlinksInPath()
let rootDir = scriptUrl.deletingLastPathComponent().deletingLastPathComponent()
let resDir = rootDir.appendingPathComponent("android/app/src/main/res")

func drawCanvas(size: Int, draw: (CGContext, CGFloat) -> Void) -> Data? {
    let s = CGFloat(size)
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: size,
        pixelsHigh: size,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else {
        return nil
    }
    rep.size = NSSize(width: s, height: s)
    guard let nsCtx = NSGraphicsContext(bitmapImageRep: rep) else {
        return nil
    }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = nsCtx
    let cg = nsCtx.cgContext
    cg.interpolationQuality = .high
    cg.setShouldAntialias(true)
    cg.setAllowsAntialiasing(true)
    draw(cg, s)
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])
}

func drawDots(cg: CGContext, size: CGFloat, radiusRatio: CGFloat, spacingRatio: CGFloat) {
    let dots: [(dx: CGFloat, r: CGFloat, g: CGFloat, b: CGFloat)] = [
        (-spacingRatio * size, 1.000, 0.502, 0.000), // #FF8000 Orange
        (0,                    0.000, 0.878, 0.329), // #00E054 Green
        ( spacingRatio * size, 0.251, 0.737, 0.957), // #40BCF4 Blue
    ]
    let radius = size * radiusRatio
    let cx = size / 2
    let cy = size / 2
    for dot in dots {
        let rect = CGRect(
            x: cx + dot.dx - radius,
            y: cy - radius,
            width: radius * 2,
            height: radius * 2
        )
        cg.setFillColor(NSColor(calibratedRed: dot.r, green: dot.g, blue: dot.b, alpha: 1.0).cgColor)
        cg.fillEllipse(in: rect)
    }
}

func drawObsidianBackdrop(cg: CGContext, size: CGFloat, clipPath: CGPath) {
    cg.saveGState()
    cg.addPath(clipPath)
    cg.clip()

    let colorSpace = CGColorSpaceCreateDeviceRGB()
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

    let glowColors = [
        NSColor(calibratedWhite: 1.0, alpha: 0.04).cgColor,
        NSColor(calibratedWhite: 1.0, alpha: 0.0).cgColor,
    ] as CFArray
    if let glow = CGGradient(colorsSpace: colorSpace, colors: glowColors, locations: [0.0, 1.0]) {
        cg.drawRadialGradient(
            glow,
            startCenter: CGPoint(x: size / 2, y: size / 2),
            startRadius: 0,
            endCenter: CGPoint(x: size / 2, y: size / 2),
            endRadius: size * 0.44,
            options: []
        )
    }

    drawDots(cg: cg, size: size, radiusRatio: 0.088, spacingRatio: 0.23)
    cg.restoreGState()
}

for spec in specs {
    let folderUrl = resDir.appendingPathComponent(spec.folder)
    try FileManager.default.createDirectory(at: folderUrl, withIntermediateDirectories: true)

    // 1. Legacy Square/Rounded Launcher Icon
    let squareData = drawCanvas(size: spec.launcherPx) { cg, s in
        let inset = s * 0.04
        let rect = CGRect(x: inset, y: inset, width: s - inset * 2, height: s - inset * 2)
        let corner = s * 0.22
        let path = CGPath(roundedRect: rect, cornerWidth: corner, cornerHeight: corner, transform: nil)
        drawObsidianBackdrop(cg: cg, size: s, clipPath: path)
    }
    if let data = squareData {
        try data.write(to: folderUrl.appendingPathComponent("ic_launcher.png"))
    }

    // 2. Round Launcher Icon
    let roundData = drawCanvas(size: spec.launcherPx) { cg, s in
        let inset = s * 0.03
        let rect = CGRect(x: inset, y: inset, width: s - inset * 2, height: s - inset * 2)
        let path = CGPath(ellipseIn: rect, transform: nil)
        drawObsidianBackdrop(cg: cg, size: s, clipPath: path)
    }
    if let data = roundData {
        try data.write(to: folderUrl.appendingPathComponent("ic_launcher_round.png"))
    }

    // 3. Adaptive Icon Foreground (dots safely inside 66% safe-zone)
    let fgData = drawCanvas(size: spec.foregroundPx) { cg, s in
        cg.clear(CGRect(x: 0, y: 0, width: s, height: s))
        drawDots(cg: cg, size: s, radiusRatio: 0.068, spacingRatio: 0.175)
    }
    if let data = fgData {
        try data.write(to: folderUrl.appendingPathComponent("ic_launcher_foreground.png"))
    }
}

print("Generated KinoVault Android launcher & adaptive icons in \(resDir.path)")
