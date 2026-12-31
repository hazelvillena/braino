// The Mac side of Braino: its window, menu bar item, shortcut and settings. The interface is
// the bundled page from preview/, and saving is in Sources/Shared.
import AppKit
import Carbon
import WebKit
import ServiceManagement

/// The global shortcut, stored in user defaults. Control–Space until someone changes it.
struct Shortcut: Equatable {
    var keyCode: UInt32
    var modifiers: UInt32 // Carbon flags
    var key: String
    static let standard = Shortcut(keyCode: UInt32(kVK_Space), modifiers: UInt32(controlKey), key: "Space")
    static let namedKeys: [Int: String] = [
        kVK_Space: "Space", kVK_Return: "↩", kVK_Tab: "⇥", kVK_Delete: "⌫",
        kVK_LeftArrow: "←", kVK_RightArrow: "→", kVK_UpArrow: "↑", kVK_DownArrow: "↓",
        kVK_F1: "F1", kVK_F2: "F2", kVK_F3: "F3", kVK_F4: "F4", kVK_F5: "F5", kVK_F6: "F6",
        kVK_F7: "F7", kVK_F8: "F8", kVK_F9: "F9", kVK_F10: "F10", kVK_F11: "F11", kVK_F12: "F12"
    ]
    var label: String {
        let symbols = [(controlKey, "⌃"), (optionKey, "⌥"), (shiftKey, "⇧"), (cmdKey, "⌘")]
            .filter { modifiers & UInt32($0.0) != 0 }.map { $0.1 }.joined()
        return symbols + (key.count > 1 ? " " : "") + key
    }
    init(keyCode: UInt32, modifiers: UInt32, key: String) {
        self.keyCode = keyCode; self.modifiers = modifiers; self.key = key
    }
    /// Shift alone is refused because it would capture ordinary typing.
    init?(keyCode: UInt16, flags: NSEvent.ModifierFlags, characters: String?) {
        guard !flags.intersection([.control, .option, .command]).isEmpty else { return nil }
        let typed = (characters ?? "").trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        let name = Shortcut.namedKeys[Int(keyCode)] ?? typed
        guard !name.isEmpty else { return nil }
        var carbon = 0
        if flags.contains(.control) { carbon |= controlKey }
        if flags.contains(.option) { carbon |= optionKey }
        if flags.contains(.shift) { carbon |= shiftKey }
        if flags.contains(.command) { carbon |= cmdKey }
        self.init(keyCode: UInt32(keyCode), modifiers: UInt32(carbon), key: name)
    }
    static func load(_ defaults: UserDefaults = .standard) -> Shortcut {
        guard let saved = defaults.dictionary(forKey: "shortcut"), let code = saved["keyCode"] as? Int,
              let modifiers = saved["modifiers"] as? Int, let key = saved["key"] as? String,
              let keyCode = UInt32(exactly: code), let flags = UInt32(exactly: modifiers) else { return .standard }
        return Shortcut(keyCode: keyCode, modifiers: flags, key: key)
    }
    func save(_ defaults: UserDefaults = .standard) {
        defaults.set(["keyCode": Int(keyCode), "modifiers": Int(modifiers), "key": key], forKey: "shortcut")
    }
}

enum LoginItem {
    static var enabled: Bool { SMAppService.mainApp.status == .enabled }
    /// Returns what the person needs to know, or nil when it simply worked.
    static func set(_ on: Bool) -> String? {
        do {
            if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
            return SMAppService.mainApp.status == .requiresApproval ? "Allow Braino in System Settings → General → Login Items." : nil
        } catch { return "Couldn’t change this. Move Braino to Applications, then try again in Settings. (\(error.localizedDescription))" }
    }
}

/// A small native window for the two things that belong to the Mac rather than to tasks.
final class SettingsController: NSWindowController, NSWindowDelegate {
    private let shortcutButton = NSButton(title: "", target: nil, action: nil)
    private let resetButton = NSButton(title: "Use Control–Space", target: nil, action: nil)
    private let loginBox = NSButton(checkboxWithTitle: "Open Braino at login", target: nil, action: nil)
    private let message = NSTextField(wrappingLabelWithString: "")
    private var monitor: Any?
    var current: () -> Shortcut = { .standard }
    var suspend: () -> Void = {}
    var resume: () -> Void = {}
    /// Returns false when macOS or another app refuses the combination.
    var apply: (Shortcut) -> Bool = { _ in false }

    convenience init() {
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 360, height: 190), styleMask: [.titled, .closable], backing: .buffered, defer: false)
        window.title = "Braino Settings"; window.isReleasedWhenClosed = false
        self.init(window: window)
        window.delegate = self
        for button in [shortcutButton, resetButton] { button.bezelStyle = .rounded; button.target = self }
        shortcutButton.action = #selector(record); resetButton.action = #selector(reset)
        loginBox.target = self; loginBox.action = #selector(toggleLogin)
        message.font = .systemFont(ofSize: NSFont.smallSystemFontSize); message.textColor = .secondaryLabelColor
        message.preferredMaxLayoutWidth = 312
        let row = NSStackView(views: [NSTextField(labelWithString: "Show or hide Braino:"), shortcutButton])
        let stack = NSStackView(views: [row, resetButton, loginBox, message])
        stack.orientation = .vertical; stack.alignment = .leading; stack.spacing = 12
        stack.edgeInsets = NSEdgeInsets(top: 20, left: 24, bottom: 20, right: 24)
        window.contentView = stack
    }
    func present(floating: Bool) {
        message.stringValue = ""; refresh()
        window?.level = floating ? .floating : .normal
        if window?.isVisible != true { window?.center() }
        showWindow(nil); NSApp.activate(ignoringOtherApps: true)
    }
    private func refresh() {
        shortcutButton.title = current().label
        shortcutButton.setAccessibilityLabel("Change shortcut, currently \(current().label)")
        resetButton.isEnabled = current() != .standard
        loginBox.state = LoginItem.enabled ? .on : .off
    }
    @objc private func record() {
        if monitor != nil { stopRecording(); return }
        // Release the current shortcut so pressing it here records it instead of hiding the app.
        suspend()
        shortcutButton.title = "Press keys…"
        message.stringValue = "Include Control, Option or Command. Esc cancels."
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self else { return event }
            if event.keyCode == UInt16(kVK_Escape) { self.stopRecording(); return nil }
            guard let next = Shortcut(keyCode: event.keyCode, flags: event.modifierFlags, characters: event.charactersIgnoringModifiers) else { NSSound.beep(); return nil }
            self.stopRecording()
            self.use(next)
            return nil
        }
    }
    private func stopRecording() {
        guard let monitor else { return }
        NSEvent.removeMonitor(monitor); self.monitor = nil
        message.stringValue = ""
        resume(); refresh()
    }
    private func use(_ shortcut: Shortcut) {
        message.stringValue = apply(shortcut) ? "Shortcut set to \(shortcut.label)." : "\(shortcut.label) is already in use. Try another combination."
        refresh()
    }
    @objc private func reset() { stopRecording(); use(.standard) }
    @objc private func toggleLogin() {
        message.stringValue = LoginItem.set(loginBox.state == .on) ?? ""
        refresh()
    }
    func windowWillClose(_ notification: Notification) { stopRecording() }
    func windowDidResignKey(_ notification: Notification) { stopRecording() }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    let store = TaskStore()
    let inbox = Inbox()
    var inboxWatch: DispatchSourceFileSystemObject?
    /// The press that is being held, so the page’s header can move the window with it.
    var press: NSEvent?
    var window: NSWindow!
    var web: WKWebView!
    var status: NSStatusItem!
    var hotkey: EventHotKeyRef?
    var shortcut = Shortcut.load()
    var showItem: NSMenuItem!
    var waitingProblem: String?
    lazy var settings: SettingsController = {
        let controller = SettingsController()
        controller.current = { [weak self] in self?.shortcut ?? .standard }
        controller.suspend = { [weak self] in self?.unregisterShortcut() }
        controller.resume = { [weak self] in self?.registerShortcut() }
        controller.apply = { [weak self] in self?.changeShortcut(to: $0) ?? false }
        return controller
    }()
    var loaded = false
    var ready = false
    func applicationDidFinishLaunching(_ notification: Notification) {
        installMenus()
        let config = WKWebViewConfiguration()
        do {
            var state = DesktopBridge.state(store)
            state["floating"] = UserDefaults.standard.bool(forKey: "floating")
            state["shortcut"] = shortcut.label
            state["assistants"] = UserDefaults.standard.stringArray(forKey: "assistants") ?? []
            // macOS runs a freshly downloaded app from a temporary place, which would be the wrong
            // path to give an assistant. The page then uses the one in Applications.
            if let helper = Bundle.main.url(forAuxiliaryExecutable: "braino-mcp")?.path,
               !helper.contains("/AppTranslocation/"), !helper.hasPrefix("/Volumes/") { state["helper"] = helper }
            // Only someone with no saved tasks is new; people updating never see the introduction.
            state["welcome"] = UserDefaults.standard.string(forKey: "welcomeStep")
                ?? (store.isNew ? "capture" : "done")
            let json = try JSONSerialization.data(withJSONObject: state, options: [.sortedKeys])
            // The class comes first, so the browser preview’s frame never shows.
            let script = "document.documentElement.classList.add('desktop'); window.brainoNativeData = \(String(decoding: json, as: UTF8.self));"
            config.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        } catch { fatalError("Could not prepare local task data: \(error)") }
        config.userContentController.add(self, name: "braino")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 410, height: 340), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = "Braino"; window.titleVisibility = .hidden; window.titlebarAppearsTransparent = true
        window.isReleasedWhenClosed = false; window.delegate = self
        window.contentView = web
        // An empty toolbar makes the title bar as tall as the page’s header, so the traffic lights
        // sit in line with the name.
        window.toolbar = NSToolbar(); window.toolbarStyle = .unifiedCompact
        if #available(macOS 15.0, *) { window.toolbar?.allowsDisplayModeCustomization = false }
        window.titlebarSeparatorStyle = .none
        window.contentMinSize = NSSize(width: 410, height: 340)
        // Matches --paper in styles.css, so the title bar blends in either appearance.
        window.backgroundColor = NSColor(name: nil) { appearance in
            appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
                ? NSColor(srgbRed: 28.0/255, green: 29.0/255, blue: 26.0/255, alpha: 1)
                : NSColor(srgbRed: 249.0/255, green: 248.0/255, blue: 242.0/255, alpha: 1)
        }
        window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        window.level = UserDefaults.standard.bool(forKey: "floating") ? .floating : .normal
        // Braino opens small, then keeps whatever size and place someone gives it.
        if !window.setFrameUsingName("Braino") { window.center() }
        window.setFrameAutosaveName("Braino")
        NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseUp]) { [weak self] event in
            self?.press = event.type == .leftMouseDown ? event : nil
            return event
        }
        guard let ui = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "UI") else { fatalError("Shared UI missing") }
        web.loadFileURL(ui, allowingReadAccessTo: ui.deletingLastPathComponent())
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let url = Bundle.main.url(forResource: "BrainoMenu", withExtension: "png"), let image = NSImage(contentsOf: url) {
            image.size = NSSize(width: 19, height: 19); image.isTemplate = true; status.button?.image = image
        }
        status.button?.setAccessibilityLabel("Braino tasks")
        let menu = NSMenu()
        showItem = menu.addItem(withTitle: "", action: #selector(show), keyEquivalent: ""); showItem.target = self
        menu.addItem(withTitle: "Hide Braino", action: #selector(hideWindow), keyEquivalent: "").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "Settings…", action: #selector(showSettings), keyEquivalent: ",").target = self
        menu.addItem(withTitle: "Quit Braino", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        status.menu = menu
        var event = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, pointer in
            guard let pointer else { return noErr }
            let delegate = Unmanaged<AppDelegate>.fromOpaque(pointer).takeUnretainedValue()
            DispatchQueue.main.async { delegate.toggleVisibility() }; return noErr
        }, 1, &event, Unmanaged.passUnretained(self).toOpaque(), nil)
        labelShortcut()
        if !registerShortcut() { warn("\(shortcut.label) is unavailable. Choose another shortcut in Settings, or use the menu bar.") }
        show()
    }
    @discardableResult func registerShortcut() -> Bool {
        unregisterShortcut()
        if ProcessInfo.processInfo.environment["BRAINO_TESTING"] == "1" { return true }
        return RegisterEventHotKey(shortcut.keyCode, shortcut.modifiers, EventHotKeyID(signature: 0x53544C4C, id: 1), GetApplicationEventTarget(), 0, &hotkey) == noErr
    }
    func unregisterShortcut() {
        if let hotkey { UnregisterEventHotKey(hotkey) }
        hotkey = nil
    }
    func changeShortcut(to next: Shortcut) -> Bool {
        let previous = shortcut
        shortcut = next
        guard registerShortcut() else { shortcut = previous; registerShortcut(); return false }
        next.save(); labelShortcut()
        return true
    }
    func labelShortcut() {
        showItem.title = "Show Braino    \(shortcut.label)"
        if ready { tell("brainoSetShortcut", shortcut.label) }
    }
    /// Call one of the page’s functions with plain values.
    func tell(_ name: String, _ values: Any...) {
        guard let data = try? JSONSerialization.data(withJSONObject: values) else { return }
        web?.evaluateJavaScript("window.\(name)?.(...\(String(decoding: data, as: UTF8.self)))", completionHandler: nil)
    }
    @objc func showSettings() { settings.present(floating: window.level == .floating) }
    func installMenus() {
        let main = NSMenu()
        let appItem = NSMenuItem(); let application = NSMenu(title: "Braino")
        application.addItem(withTitle: "About Braino", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        application.addItem(withTitle: "Settings…", action: #selector(showSettings), keyEquivalent: ",").target = self
        application.addItem(.separator())
        application.addItem(withTitle: "Hide Braino", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        application.addItem(withTitle: "Quit Braino", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = application; main.addItem(appItem)
        let editItem = NSMenuItem(); let edit = NSMenu(title: "Edit")
        for (title, selector, key) in [("Undo", "undo:", "z"), ("Redo", "redo:", "Z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] {
            let item = NSMenuItem(title: title, action: Selector(selector), keyEquivalent: key)
            item.keyEquivalentModifierMask = title == "Redo" ? [.command, .shift] : [.command]
            edit.addItem(item)
        }
        editItem.submenu = edit; main.addItem(editItem)
        let windowItem = NSMenuItem(); let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowItem.submenu = windowMenu; main.addItem(windowItem)
        NSApp.mainMenu = main
    }
    @objc func show() {
        window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
        focusCapture()
    }
    @objc func hideWindow() {
        window.orderOut(nil)
        NSApp.hide(nil)
    }
    /// Closing tucks Braino away like the shortcut does, returning focus to the previous app.
    func windowShouldClose(_ sender: NSWindow) -> Bool { hideWindow(); return false }
    @objc func toggleVisibility() {
        if window.isVisible && window.isKeyWindow && NSApp.isActive { hideWindow(); return }
        show()
        if ready { tell("brainoSummoned") }
    }
    func focusCapture() {
        guard ready else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) {
            guard self.window.isVisible, NSApp.isActive else { return }
            self.window.makeFirstResponder(self.web)
            self.tell("brainoFocusCapture")
        }
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        do {
            switch type {
            case "save":
                guard loaded, let rows = body["tasks"] as? [[String: Any]] else { return }
                try store.save(tasks: DesktopBridge.tasks(rows, existing: store.tasks))
            case "categories":
                guard loaded, let categories = body["categories"] as? [String] else { return }
                try store.save(categories: categories)
            case "store":
                guard loaded, let name = body["name"] as? String, let value = body["value"] else { return }
                try store.save(name, value)
            case "ready":
                ready = true; focusCapture()
                if let problem = waitingProblem { waitingProblem = nil; warn(problem) }
                watchInbox()
            case "pin":
                let enabled = body["enabled"] as? Bool == true
                UserDefaults.standard.set(enabled, forKey: "floating"); window.level = enabled ? .floating : .normal
            case "copy":
                guard let text = body["text"] as? String else { return }
                NSPasteboard.general.clearContents(); NSPasteboard.general.setString(text, forType: .string)
            case "drag":
                if let press { window.performDrag(with: press) }
            case "zoom": window.performZoom(nil)
            case "hide": hideWindow()
            case "settings": showSettings()
            case "welcome":
                if let step = body["step"] as? String, ["shortcut", "login", "done"].contains(step) {
                    UserDefaults.standard.set(step, forKey: "welcomeStep")
                }
            case "login":
                if let problem = LoginItem.set(true) { warn(problem) } else { tell("brainoSay", "Braino will open when your Mac starts.") }
            default: break
            }
        } catch { warn("Couldn’t save changes: \(error.localizedDescription)") }
    }
    /// Show a real problem. One found during launch waits until the page can show it.
    func warn(_ problem: String) {
        guard ready else { waitingProblem = problem; return }
        tell("brainoSaveFailed", problem)
    }
    /// Take in what assistants left, now and whenever something new arrives.
    func watchInbox() {
        guard inboxWatch == nil, store.problem == nil else { return }
        try? FileManager.default.createDirectory(at: inbox.folder, withIntermediateDirectories: true)
        let descriptor = open(inbox.folder.path, O_EVTONLY)
        guard descriptor >= 0 else { return }
        let watch = DispatchSource.makeFileSystemObjectSource(fileDescriptor: descriptor, eventMask: .write, queue: .main)
        watch.setEventHandler { [weak self] in self?.takeInbox() }
        watch.setCancelHandler { close(descriptor) }
        watch.resume()
        inboxWatch = watch
        takeInbox()
    }
    func takeInbox() {
        for delivery in inbox.waiting() {
            // Gone before the page hears of it, so nothing can arrive twice.
            guard (try? FileManager.default.removeItem(at: delivery.file)) != nil else { continue }
            if delivery.hello {
                let known = UserDefaults.standard.stringArray(forKey: "assistants") ?? []
                guard !known.contains(delivery.who) else { continue }
                UserDefaults.standard.set(known + [delivery.who], forKey: "assistants")
                tell("brainoAssistants", known + [delivery.who])
            } else if !delivery.items.isEmpty {
                tell("brainoArrive", delivery.items, delivery.who)
            }
        }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        decisionHandler(url.isFileURL || url.absoluteString == "about:blank" ? .allow : .cancel)
    }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool { if !flag { show() }; return true }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
