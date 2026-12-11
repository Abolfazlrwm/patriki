// Launch an installed copy (never the mounted DMG), identify its actual window, and
// close normally. Use native accessibility only if already granted; never change TCC.
import AppKit
import ApplicationServices
import Foundation

struct Failed: Error, CustomStringConvertible {
    let description: String
    init(_ reason: String) { description = reason }
}
func wait(_ label: String, seconds: Double = 20, _ condition: () -> Bool) throws {
    let deadline = Date().addingTimeInterval(seconds)
    while Date() < deadline {
        if condition() { return }
        RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
    throw Failed("Timed out waiting for \(label)")
}
func attribute(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
    var value: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, key as CFString, &value) == .success ? value : nil
}
func descendants(_ root: AXUIElement) -> [AXUIElement] {
    var all = [AXUIElement](), queue = [root]
    while !queue.isEmpty && all.count < 2000 {
        let e = queue.removeLast()
        all.append(e)
        if let children = attribute(e, kAXChildrenAttribute) as? [AXUIElement] { queue.append(contentsOf: children) }
    }
    return all
}
func label(_ e: AXUIElement) -> String {
    [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute].compactMap { attribute(e, $0) as? String }.joined(separator: " ")
}
func press(_ root: AXUIElement, _ name: String) throws {
    var match: AXUIElement?
    try wait(name) {
        match = descendants(root).first { e in
            let role = attribute(e, kAXRoleAttribute) as? String
            return ["AXButton", "AXLink", "AXRadioButton"].contains(role ?? "") && label(e).localizedCaseInsensitiveContains(name)
        }
        return match != nil
    }
    guard let element = match, AXUIElementPerformAction(element, kAXPressAction as CFString) == .success else { throw Failed("Cannot activate \(name)") }
}
func run() throws {
    let url = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
    let app = try NSWorkspace.shared.launchApplication(at: url, options: [.newInstance], configuration: [:])
    guard let bundle = app.bundleURL, bundle.resolvingSymlinksInPath() == url.resolvingSymlinksInPath() else { throw Failed("Wrong running bundle") }
    defer { if !app.isTerminated { _ = app.terminate() } }
    try wait("installed window") {
        let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]
        return windows?.contains { w in (w[kCGWindowOwnerPID as String] as? Int32) == app.processIdentifier && (w[kCGWindowLayer as String] as? Int) == 0 } == true
    }
    print("PASS macOS installed bundle launched and presented a native window")
    if AXIsProcessTrusted() {
        let root = AXUIElementCreateApplication(app.processIdentifier)
        try wait("loaded frontend") { descendants(root).contains { (attribute($0, kAXRoleAttribute) as? String) == "AXLink" } }
        if descendants(root).contains(where: { (attribute($0, kAXRoleAttribute) as? String) == "AXButton" && label($0).contains("English") }) { try press(root, "English") }
        try press(root, "Quick play: Four in a Row")
        try press(root, "Two players on this device")
        try press(root, "Start game")
        for column in [4, 5, 4, 5, 4, 5, 4] { try press(root, "Drop a disc in column \(column)") }
        try wait("offline win") { descendants(root).contains { label($0).contains("Player 1 wins!") } }
        print("PASS macOS offline two-player match and terminal result")
    } else {
        print("NOT TESTED macOS offline gameplay: no Accessibility grant on this runner; no permission prompt or bypass requested")
    }
    guard app.terminate() else { throw Failed("Normal quit was refused") }
    try wait("normal quit") { app.isTerminated }
    print("PASS macOS normal application quit")
}
do { try run() } catch { print("FAIL macOS qualification: \(error)"); exit(1) }
