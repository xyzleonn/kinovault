import AppKit
import Foundation

let scriptDir = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
let rootDir = scriptDir.deletingLastPathComponent()
let buildDir = rootDir.appendingPathComponent("build", isDirectory: true)
try FileManager.default.createDirectory(at: buildDir, withIntermediateDirectories: true)

// Read app version from package.json
var appVersion = "1.1.0"
let pkgUrl = rootDir.appendingPathComponent("package.json")
if let pkgData = try? Data(contentsOf: pkgUrl),
   let pkgObj = try? JSONSerialization.jsonObject(with: pkgData) as? [String: Any],
   let ver = pkgObj["version"] as? String {
    appVersion = ver
}

func makeBitmapContext(width: Int, height: Int) -> (NSBitmapImageRep, NSGraphicsContext, CGContext) {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: width,
        pixelsHigh: height,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: width * 4,
        bitsPerPixel: 32
    ), let ctx = NSGraphicsContext(bitmapImageRep: rep) else {
        fputs("Failed to allocate bitmap context\n", stderr)
        exit(1)
    }
    rep.size = NSSize(width: width, height: height)
    return (rep, ctx, ctx.cgContext)
}

func writePng(_ rep: NSBitmapImageRep, to url: URL) {
    guard let png = rep.representation(using: .png, properties: [:]) else {
        fputs("Failed to encode PNG \(url.path)\n", stderr)
        exit(1)
    }
    try! png.write(to: url)
}

/// Writes an exact uncompressed 24-bit BGR bottom-up Windows BMP (required by NSIS)
func write24BitBmp(_ rep: NSBitmapImageRep, to url: URL) {
    let w = rep.pixelsWide
    let h = rep.pixelsHigh
    guard let src = rep.bitmapData else {
        fputs("Missing bitmap data for BMP\n", stderr)
        exit(1)
    }
    let srcBpr = rep.bytesPerRow
    let rowSize = ((w * 3 + 3) / 4) * 4
    let pixelArraySize = rowSize * h
    let fileSize = 54 + pixelArraySize

    var data = Data(count: fileSize)
    data.withUnsafeMutableBytes { ptr in
        let b = ptr.bindMemory(to: UInt8.self).baseAddress!
        // BITMAPFILEHEADER (14 bytes)
        b[0] = 0x42; b[1] = 0x4D // "BM"
        func writeU32(_ off: Int, _ val: UInt32) {
            b[off] = UInt8(val & 0xFF)
            b[off + 1] = UInt8((val >> 8) & 0xFF)
            b[off + 2] = UInt8((val >> 16) & 0xFF)
            b[off + 3] = UInt8((val >> 24) & 0xFF)
        }
        func writeU16(_ off: Int, _ val: UInt16) {
            b[off] = UInt8(val & 0xFF)
            b[off + 1] = UInt8((val >> 8) & 0xFF)
        }
        writeU32(2, UInt32(fileSize))
        writeU32(10, 54) // pixel data offset

        // BITMAPINFOHEADER (40 bytes)
        writeU32(14, 40)
        writeU32(18, UInt32(bitPattern: Int32(w)))
        writeU32(22, UInt32(bitPattern: Int32(h)))
        writeU16(26, 1) // planes
        writeU16(28, 24) // bpp
        writeU32(30, 0) // BI_RGB uncompressed
        writeU32(34, UInt32(pixelArraySize))
        writeU32(38, 2835)
        writeU32(42, 2835)

        // Bottom-up BGR pixels
        for bmpY in 0..<h {
            let srcY = h - 1 - bmpY
            let dstRow = 54 + bmpY * rowSize
            let srcRow = srcY * srcBpr
            for x in 0..<w {
                let s = srcRow + x * 4
                let d = dstRow + x * 3
                b[d] = src[s + 2]     // B
                b[d + 1] = src[s + 1] // G
                b[d + 2] = src[s]     // R
            }
        }
    }
    try! data.write(to: url)
}

func drawSignatureDots(cg: CGContext, centerX: CGFloat, centerY: CGFloat, radius: CGFloat, spacing: CGFloat) {
    let dots: [(dx: CGFloat, r: CGFloat, g: CGFloat, b: CGFloat)] = [
        (-spacing, 1.000, 0.502, 0.000), // #FF8000
        (0,        0.000, 0.878, 0.329), // #00E054
        (spacing,  0.251, 0.737, 0.957), // #40BCF4
    ]
    for dot in dots {
        let rect = CGRect(x: centerX + dot.dx - radius, y: centerY - radius, width: radius * 2, height: radius * 2)
        cg.setFillColor(NSColor(calibratedRed: dot.r, green: dot.g, blue: dot.b, alpha: 1.0).cgColor)
        cg.fillEllipse(in: rect)
    }
}

func drawDmgBackground(scale: CGFloat, outUrl: URL) {
    let logicalW: CGFloat = 660
    let logicalH: CGFloat = 420
    let pxW = Int(logicalW * scale)
    let pxH = Int(logicalH * scale)

    let (rep, nsCtx, cg) = makeBitmapContext(width: pxW, height: pxH)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = nsCtx
    cg.scaleBy(x: scale, y: scale)
    cg.interpolationQuality = .high
    cg.setShouldAntialias(true)
    cg.setAllowsAntialiasing(true)

    let colorSpace = CGColorSpaceCreateDeviceRGB()

    // 1. Deep Obsidian Gradient
    let bgColors = [
        NSColor(calibratedRed: 0.039, green: 0.051, blue: 0.078, alpha: 1.0).cgColor,
        NSColor(calibratedRed: 0.071, green: 0.098, blue: 0.149, alpha: 1.0).cgColor,
    ] as CFArray
    if let bgGrad = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0]) {
        cg.drawLinearGradient(bgGrad, start: CGPoint(x: 330, y: 0), end: CGPoint(x: 330, y: logicalH), options: [])
    }

    // 2. Ambient emerald / amber / sky corner glows
    let glows: [(CGPoint, CGFloat, NSColor)] = [
        (CGPoint(x: 490, y: 200), 230, NSColor(calibratedRed: 0.0, green: 0.878, blue: 0.329, alpha: 0.12)),
        (CGPoint(x: 150, y: 290), 210, NSColor(calibratedRed: 1.0, green: 0.502, blue: 0.0, alpha: 0.07)),
        (CGPoint(x: 330, y: 380), 220, NSColor(calibratedRed: 0.251, green: 0.737, blue: 0.957, alpha: 0.07)),
    ]
    for (pt, radius, col) in glows {
        let gColors = [col.cgColor, NSColor(calibratedWhite: 0, alpha: 0).cgColor] as CFArray
        if let g = CGGradient(colorsSpace: colorSpace, colors: gColors, locations: [0.0, 1.0]) {
            cg.drawRadialGradient(g, startCenter: pt, startRadius: 0, endCenter: pt, endRadius: radius, options: [])
        }
    }

    // 3. Top Header: 3-dot emblem + "KinoVault" + subtitle
    let dotsCenter = CGPoint(x: 248, y: 348)
    drawSignatureDots(cg: cg, centerX: dotsCenter.x, centerY: dotsCenter.y, radius: 5.5, spacing: 14)

    let titleAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 25, weight: .bold),
        .foregroundColor: NSColor(calibratedRed: 0.95, green: 0.97, blue: 1.0, alpha: 1.0),
    ]
    let titleStr = NSAttributedString(string: "KinoVault", attributes: titleAttr)
    titleStr.draw(at: NSPoint(x: 276, y: 333))

    let subStyle = NSMutableParagraphStyle()
    subStyle.alignment = .center
    let subAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 13, weight: .medium),
        .foregroundColor: NSColor(calibratedRed: 0.58, green: 0.64, blue: 0.73, alpha: 1.0),
        .paragraphStyle: subStyle,
    ]
    NSAttributedString(string: "Zum Installieren in Programme ziehen", attributes: subAttr)
        .draw(in: NSRect(x: 80, y: 298, width: 500, height: 22))

    // 4. Glass Icon Drop-Wells centered on Finder coordinates (180, 225) & (480, 225) -> cgY = 420 - 225 = 195
    let wellSize: CGFloat = 166
    let centerY: CGFloat = 195

    let leftWell = NSRect(x: 180 - wellSize / 2, y: centerY - wellSize / 2, width: wellSize, height: wellSize)
    let leftPath = NSBezierPath(roundedRect: leftWell, xRadius: 26, yRadius: 26)
    NSColor(calibratedWhite: 1.0, alpha: 0.035).setFill()
    leftPath.fill()
    NSColor(calibratedWhite: 1.0, alpha: 0.12).setStroke()
    leftPath.lineWidth = 1.2
    leftPath.stroke()

    let rightWell = NSRect(x: 480 - wellSize / 2, y: centerY - wellSize / 2, width: wellSize, height: wellSize)
    let rightPath = NSBezierPath(roundedRect: rightWell, xRadius: 26, yRadius: 26)
    NSColor(calibratedRed: 0.0, green: 0.878, blue: 0.329, alpha: 0.06).setFill()
    rightPath.fill()
    NSColor(calibratedRed: 0.0, green: 0.878, blue: 0.329, alpha: 0.38).setStroke()
    rightPath.lineWidth = 1.6
    let dashes: [CGFloat] = [6, 5]
    rightPath.setLineDash(dashes, count: 2, phase: 0)
    rightPath.stroke()

    // 5. Sleek glowing emerald Drag Arrow centered at (330, 195)
    cg.saveGState()
    cg.setStrokeColor(NSColor(calibratedRed: 0.0, green: 0.878, blue: 0.329, alpha: 0.95).cgColor)
    cg.setLineWidth(3.2)
    cg.setLineCap(.round)
    cg.setLineJoin(.round)
    cg.setShadow(offset: .zero, blur: 10, color: NSColor(calibratedRed: 0.0, green: 0.878, blue: 0.329, alpha: 0.6).cgColor)

    let arrowPath = CGMutablePath()
    arrowPath.move(to: CGPoint(x: 292, y: centerY))
    arrowPath.addLine(to: CGPoint(x: 368, y: centerY))
    arrowPath.move(to: CGPoint(x: 354, y: centerY + 12))
    arrowPath.addLine(to: CGPoint(x: 368, y: centerY))
    arrowPath.addLine(to: CGPoint(x: 354, y: centerY - 12))
    cg.addPath(arrowPath)
    cg.strokePath()
    cg.restoreGState()

    // 6. Footer Version Pill
    let footerStyle = NSMutableParagraphStyle()
    footerStyle.alignment = .center
    let footerAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.monospacedSystemFont(ofSize: 11, weight: .medium),
        .foregroundColor: NSColor(calibratedRed: 0.44, green: 0.51, blue: 0.62, alpha: 1.0),
        .paragraphStyle: footerStyle,
    ]
    NSAttributedString(string: "v\(appVersion)  ·  Apple Silicon  ·  macOS", attributes: footerAttr)
        .draw(in: NSRect(x: 130, y: 20, width: 400, height: 18))

    NSGraphicsContext.restoreGraphicsState()
    writePng(rep, to: outUrl)
}

func drawNsisSidebarBmp(outUrl: URL) {
    let w = 164
    let h = 314
    let (rep, nsCtx, cg) = makeBitmapContext(width: w, height: h)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = nsCtx
    cg.setShouldAntialias(true)

    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bgColors = [
        NSColor(calibratedRed: 0.043, green: 0.055, blue: 0.082, alpha: 1.0).cgColor,
        NSColor(calibratedRed: 0.082, green: 0.114, blue: 0.173, alpha: 1.0).cgColor,
    ] as CFArray
    if let g = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0]) {
        cg.drawLinearGradient(g, start: CGPoint(x: 82, y: 0), end: CGPoint(x: 82, y: 314), options: [])
    }

    // Subtle green glow top-center
    let glowColors = [
        NSColor(calibratedRed: 0.0, green: 0.878, blue: 0.329, alpha: 0.16).cgColor,
        NSColor(calibratedWhite: 0, alpha: 0).cgColor,
    ] as CFArray
    if let gg = CGGradient(colorsSpace: colorSpace, colors: glowColors, locations: [0.0, 1.0]) {
        cg.drawRadialGradient(gg, startCenter: CGPoint(x: 82, y: 215), startRadius: 0, endCenter: CGPoint(x: 82, y: 215), endRadius: 95, options: [])
    }

    drawSignatureDots(cg: cg, centerX: 82, centerY: 222, radius: 10, spacing: 26)

    let style = NSMutableParagraphStyle()
    style.alignment = .center
    let titleAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 20, weight: .bold),
        .foregroundColor: NSColor(calibratedRed: 0.95, green: 0.97, blue: 1.0, alpha: 1.0),
        .paragraphStyle: style,
    ]
    NSAttributedString(string: "KinoVault", attributes: titleAttr)
        .draw(in: NSRect(x: 8, y: 170, width: 148, height: 28))

    let subAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 10.5, weight: .medium),
        .foregroundColor: NSColor(calibratedRed: 0.56, green: 0.63, blue: 0.74, alpha: 1.0),
        .paragraphStyle: style,
    ]
    NSAttributedString(string: "Film · Serie · Anime", attributes: subAttr)
        .draw(in: NSRect(x: 8, y: 146, width: 148, height: 18))

    // Accent divider on right edge
    cg.setFillColor(NSColor(calibratedRed: 0.0, green: 0.878, blue: 0.329, alpha: 0.55).cgColor)
    cg.fill(CGRect(x: 162, y: 0, width: 2, height: 314))

    NSGraphicsContext.restoreGraphicsState()
    write24BitBmp(rep, to: outUrl)
}

func drawNsisHeaderBmp(outUrl: URL) {
    let w = 150
    let h = 57
    let (rep, nsCtx, cg) = makeBitmapContext(width: w, height: h)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = nsCtx
    cg.setShouldAntialias(true)

    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bgColors = [
        NSColor(calibratedRed: 0.055, green: 0.075, blue: 0.114, alpha: 1.0).cgColor,
        NSColor(calibratedRed: 0.086, green: 0.114, blue: 0.169, alpha: 1.0).cgColor,
    ] as CFArray
    if let g = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0]) {
        cg.drawLinearGradient(g, start: CGPoint(x: 0, y: 28), end: CGPoint(x: 150, y: 28), options: [])
    }

    drawSignatureDots(cg: cg, centerX: 108, centerY: 28.5, radius: 5.5, spacing: 14)

    NSGraphicsContext.restoreGraphicsState()
    write24BitBmp(rep, to: outUrl)
}

drawDmgBackground(scale: 1.0, outUrl: buildDir.appendingPathComponent("dmg-background.png"))
drawDmgBackground(scale: 2.0, outUrl: buildDir.appendingPathComponent("dmg-background@2x.png"))
drawNsisSidebarBmp(outUrl: buildDir.appendingPathComponent("nsis-sidebar.bmp"))
drawNsisHeaderBmp(outUrl: buildDir.appendingPathComponent("nsis-header.bmp"))
print("Rendered DMG Retina backgrounds and NSIS 24-bit BMP assets in \(buildDir.path)")
