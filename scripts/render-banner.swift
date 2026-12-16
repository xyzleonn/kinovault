// Draws the README banner:
// swift scripts/render-banner.swift docs/icon.png docs/banner.png
import AppKit

let arguments = CommandLine.arguments
let icon = NSImage(contentsOfFile: arguments[1])!
let width: CGFloat = 1000, height: CGFloat = 300

func colour(_ hex: Int, _ alpha: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: alpha)
}

// Drawn at twice the size for Retina screens.
let bitmap = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: Int(width) * 2, pixelsHigh: Int(height) * 2, bitsPerSample: 8,
    samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
    bytesPerRow: 0, bitsPerPixel: 0)!
bitmap.size = NSSize(width: width, height: height)
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)

let card = NSBezierPath(roundedRect: NSRect(x: 1, y: 1, width: width - 2, height: height - 2), xRadius: 24, yRadius: 24)
NSGraphicsContext.saveGraphicsState()
card.addClip()
NSGradient(starting: colour(0x12161F), ending: colour(0x090B10))!.draw(in: card.bounds, angle: -90)
NSGradient(starting: colour(0x00E054, 0.18), ending: colour(0x00E054, 0))!.draw(
    fromCenter: NSPoint(x: 150, y: 190), radius: 0, toCenter: NSPoint(x: 150, y: 190), radius: 420, options: [])

// The app's three dots (film, series, anime), large and faint, on the right.
for (index, hex) in [0xFF9500, 0x00E054, 0x4CC9F9].enumerated() {
    colour(hex, 0.16).setFill()
    NSBezierPath(ovalIn: NSRect(x: 700 + CGFloat(index) * 96, y: 112, width: 76, height: 76)).fill()
}

// The icon file has a transparent border of one tenth on each side.
icon.draw(in: NSRect(x: 57, y: 90, width: 120, height: 120))

func write(_ text: String, x: CGFloat, y: CGFloat, size: CGFloat, weight: NSFont.Weight, colour: NSColor,
           rounded: Bool = false, spacing: CGFloat = 0) {
    var font = NSFont.systemFont(ofSize: size, weight: weight)
    if rounded, let descriptor = font.fontDescriptor.withDesign(.rounded) {
        font = NSFont(descriptor: descriptor, size: size)!
    }
    NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: colour, .kern: spacing])
        .draw(at: NSPoint(x: x, y: y))
}

write("KinoVault", x: 196, y: 157, size: 52, weight: .bold, colour: colour(0xF2F5FA))
write("Filme, Serien und Anime in einer Watchlist", x: 198, y: 126, size: 18,
      weight: .regular, colour: colour(0x9AA7BD))
write("MACOS  ·  WINDOWS  ·  ANDROID  ·  IPHONE & WEB", x: 198, y: 68, size: 12,
      weight: .semibold, colour: colour(0x00E054, 0.85), spacing: 1.6)

NSGraphicsContext.restoreGraphicsState()
colour(0xFFFFFF, 0.10).setStroke()
card.lineWidth = 1
card.stroke()
try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: arguments[2]))
