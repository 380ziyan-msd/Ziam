// Ziam for Mac — a native window around Ziam Player.
// Loads the live app (always up to date) and falls back to the copy inside the app when offline.
import AppKit
import WebKit

let LIVE = URL(string: ProcessInfo.processInfo.environment["ZIAM_URL"] ?? "https://380ziyan-msd.github.io/Ziam/?app=mac")!
let APP_HOSTS: Set<String> = Set(["380ziyan-msd.github.io", LIVE.host ?? ""])

/// Clicks work straight away, even when the window isn't active yet (like Music.app).
final class ZiamWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, NSWindowDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var triedOffline = false

    func applicationDidFinishLaunching(_ note: Notification) {
        buildMenu()

        let cfg = WKWebViewConfiguration()
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.allowsAirPlayForMediaPlayback = true
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
        cfg.preferences.setValue(true, forKey: "fullScreenEnabled")
        cfg.applicationNameForUserAgent = "Version/18.0 Safari/605.1.15 ZiamMac/1.0"
        cfg.websiteDataStore = .default()
        // Ziam Sound Engine: the web app sends its sound settings here, the Mac shapes the full songs
        cfg.userContentController.add(self, name: "ziamfx")
        cfg.userContentController.addUserScript(WKUserScript(source: "window.__ZIAM_FX = \(NativeFX.shared.supported ? 1 : 0);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        NativeFX.shared.onStatus = { [weak self] json in
            self?.web.evaluateJavaScript("window.__ziamFXStatus && window.__ziamFXStatus(\(json))")
        }

        web = ZiamWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        web.allowsMagnification = false
        web.setValue(false, forKey: "drawsBackground") // no white flash while loading

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "Ziam"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.isMovableByWindowBackground = true
        window.backgroundColor = .black
        window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(width: 420, height: 560)
        window.contentView = web
        window.delegate = self
        window.collectionBehavior = [.fullScreenPrimary]
        window.center()
        window.setFrameAutosaveName("ZiamMain")
        window.makeKeyAndOrderFront(nil)

        web.load(URLRequest(url: LIVE, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 12))
        NSApp.activate(ignoringOtherApps: true)
        if ProcessInfo.processInfo.environment["ZIAM_FX_DEBUG"] != nil {
            Timer.scheduledTimer(withTimeInterval: 4, repeats: true) { [weak self] _ in
                self?.web.evaluateJavaScript("JSON.stringify([location.href, window.__ZIAM_FX, typeof window.webkit?.messageHandlers?.ziamfx, document.title, document.querySelector('#fx-status')?.textContent || ''])") { r, e in
                    FileHandle.standardError.write("[ziamfx-js] \(r ?? e ?? "nil")\n".data(using: .utf8)!)
                }
            }
        }
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "ziamfx", let str = message.body as? String, let data = str.data(using: .utf8),
              let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        if obj["cmd"] as? String == "privacy" { NativeFX.shared.openPrivacySettings(); return }
        NativeFX.shared.update(obj)
    }

    // Closing the window keeps the music playing (like Music.app); click the Dock icon to come back.
    func windowShouldClose(_ sender: NSWindow) -> Bool { sender.orderOut(nil); return false }
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if !hasVisibleWindows { window.makeKeyAndOrderFront(nil) }
        return true
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { false }

    // ---------- offline: use the copy bundled inside Ziam.app ----------
    func loadOffline() {
        guard !triedOffline, let dir = Bundle.main.resourceURL?.appendingPathComponent("web"),
              FileManager.default.fileExists(atPath: dir.appendingPathComponent("index.html").path) else { return }
        triedOffline = true
        web.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { loadOffline() }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {}
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    // ---------- links: Ziam stays inside, everything else opens in your browser ----------
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return }
        guard let url = action.request.url else { decisionHandler(.allow); return }
        let isMain = action.targetFrame?.isMainFrame ?? true
        let scheme = url.scheme ?? ""
        if isMain, scheme == "http" || scheme == "https", let host = url.host, !APP_HOSTS.contains(host) {
            NSWorkspace.shared.open(url); decisionHandler(.cancel); return
        }
        if ["mailto", "spotify", "music", "itms", "itmss", "youtube"].contains(scheme) {
            NSWorkspace.shared.open(url); decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }
    // target=_blank / window.open → default browser
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { NSWorkspace.shared.open(url) }
        return nil
    }

    // ---------- "Import music" / settings file pickers ----------
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let p = NSOpenPanel()
        p.allowsMultipleSelection = parameters.allowsMultipleSelection
        p.canChooseDirectories = parameters.allowsDirectories
        p.canChooseFiles = true
        p.beginSheetModal(for: window) { r in completionHandler(r == .OK ? p.urls : nil) }
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = message; a.runModal(); completionHandler()
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        completionHandler(a.runModal() == .alertFirstButtonReturn)
    }

    // ---------- "Export Settings" → Downloads folder ----------
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        var dest = dir.appendingPathComponent(suggestedFilename)
        var n = 1
        while FileManager.default.fileExists(atPath: dest.path) {
            let base = (suggestedFilename as NSString).deletingPathExtension, ext = (suggestedFilename as NSString).pathExtension
            dest = dir.appendingPathComponent("\(base) \(n)" + (ext.isEmpty ? "" : ".\(ext)")); n += 1
        }
        completionHandler(dest)
    }
    func downloadDidFinish(_ download: WKDownload) { NSSound(named: "Glass")?.play() }

    // ---------- menus ----------
    @objc func reload() { triedOffline = false; web.load(URLRequest(url: LIVE)) }
    @objc func showMain() { window.makeKeyAndOrderFront(nil) }
    @objc func goHome() { web.evaluateJavaScript("location.hash = '#home'") }
    @objc func goSearch() { window.makeKeyAndOrderFront(nil); web.evaluateJavaScript("document.querySelector('#gs-input')?.focus()") }
    @objc func playPause() { web.evaluateJavaScript("document.querySelector('[data-act=\"toggle\"]')?.click()") }
    @objc func next() { web.evaluateJavaScript("document.querySelector('[data-act=\"next\"]')?.click()") }
    @objc func prev() { web.evaluateJavaScript("document.querySelector('[data-act=\"prev\"]')?.click()") }

    func buildMenu() {
        let main = NSMenu()
        func item(_ t: String, _ a: Selector?, _ k: String, _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = mods; return i
        }
        let app = NSMenu()
        app.addItem(item("About Ziam", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""))
        app.addItem(.separator())
        app.addItem(item("Hide Ziam", #selector(NSApplication.hide(_:)), "h"))
        app.addItem(item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]))
        app.addItem(item("Show All", #selector(NSApplication.unhideAllApplications(_:)), ""))
        app.addItem(.separator())
        app.addItem(item("Quit Ziam", #selector(NSApplication.terminate(_:)), "q"))
        let edit = NSMenu(title: "Edit")
        edit.addItem(item("Undo", Selector(("undo:")), "z"))
        edit.addItem(item("Redo", Selector(("redo:")), "z", [.command, .shift]))
        edit.addItem(.separator())
        edit.addItem(item("Cut", #selector(NSText.cut(_:)), "x"))
        edit.addItem(item("Copy", #selector(NSText.copy(_:)), "c"))
        edit.addItem(item("Paste", #selector(NSText.paste(_:)), "v"))
        edit.addItem(item("Select All", #selector(NSText.selectAll(_:)), "a"))
        let ctl = NSMenu(title: "Controls")
        ctl.addItem(item("Play / Pause", #selector(playPause), " ", []))
        ctl.addItem(item("Next", #selector(next), String(UnicodeScalar(NSRightArrowFunctionKey)!)))
        ctl.addItem(item("Previous", #selector(prev), String(UnicodeScalar(NSLeftArrowFunctionKey)!)))
        ctl.addItem(.separator())
        ctl.addItem(item("Search", #selector(goSearch), "f"))
        ctl.addItem(item("Home", #selector(goHome), "1"))
        let view = NSMenu(title: "View")
        view.addItem(item("Reload", #selector(reload), "r"))
        view.addItem(item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]))
        let win = NSMenu(title: "Window")
        win.addItem(item("Ziam", #selector(showMain), "0"))
        win.addItem(item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"))
        win.addItem(item("Close", #selector(NSWindow.performClose(_:)), "w"))
        for (title, sub) in [("Ziam", app), ("Edit", edit), ("Controls", ctl), ("View", view), ("Window", win)] {
            let top = NSMenuItem(title: title, action: nil, keyEquivalent: ""); top.submenu = sub; main.addItem(top)
        }
        NSApp.mainMenu = main
        NSApp.windowsMenu = win
        // the space bar must keep typing spaces in the search field: remove its menu shortcut
        ctl.items.first?.keyEquivalent = ""
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
