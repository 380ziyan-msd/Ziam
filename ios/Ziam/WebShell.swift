import SwiftUI
import WebKit
import MediaPlayer
import StoreKit
import AVKit

/// The app shows the exact Ziam design (the same pages as the web app), while full songs are
/// played by the iPhone itself through Apple Music: they keep playing when the phone is locked,
/// get previous / next in the Dynamic Island and follow the iPhone's Equalizer and audio quality.
struct WebRoot: UIViewRepresentable {
    static let home = URL(string: "https://380ziyan-msd.github.io/Ziam/?app=ios")!

    func makeCoordinator() -> NativeBridge { NativeBridge() }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.allowsAirPlayForMediaPlayback = true
        let ucc = WKUserContentController()
        ucc.addUserScript(WKUserScript(source: "window.ZIAM_NATIVE = { platform: 'ios', v: 1 };", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ucc.add(context.coordinator, name: "ziam")
        cfg.userContentController = ucc
        let web = WKWebView(frame: .zero, configuration: cfg)
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.allowsBackForwardNavigationGestures = false
        web.allowsLinkPreview = false
        web.navigationDelegate = context.coordinator
        context.coordinator.web = web
        web.load(URLRequest(url: Self.home, cachePolicy: .reloadRevalidatingCacheData))
        return web
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

@MainActor
final class NativeBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    weak var web: WKWebView?
    private let player = MPMusicPlayerController.applicationQueuePlayer
    private var cache: [String: String] = [:]          // "artist|title" → Apple Music song id
    private var queued: [(id: String, offset: Int)] = [] // what the iPhone is playing, and where it sits in Ziam's queue
    private var generation = 0
    private var lastState: MPMusicPlaybackState = .stopped
    private var timer: Timer?
    private var picker: AVRoutePickerView?

    override init() {
        super.init()
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
        player.beginGeneratingPlaybackNotifications()
        let nc = NotificationCenter.default
        nc.addObserver(forName: .MPMusicPlayerControllerNowPlayingItemDidChange, object: player, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.itemChanged() }
        }
        nc.addObserver(forName: .MPMusicPlayerControllerPlaybackStateDidChange, object: player, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.stateChanged() }
        }
        nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.sendRoute() }
        }
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.sendState() }
        }
    }

    // MARK: Messages from the page

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let m = message.body as? [String: Any], let cmd = m["cmd"] as? String else { return }
        switch cmd {
        case "hello": sendRoute(); sendState()
        case "play": Task { await play(m) }
        case "pause": player.pause()
        case "resume": player.play()
        case "stop": generation += 1; queued = []; player.stop()
        case "seek": if let t = m["t"] as? Double { player.currentPlaybackTime = t }
        case "routePicker": showRoutePicker()
        default: break
        }
    }

    private func play(_ m: [String: Any]) async {
        generation += 1
        let gen = generation
        let reqID = m["id"] ?? 0
        let items = (m["items"] as? [[String: Any]]) ?? []
        let autoplay = (m["autoplay"] as? Bool) ?? true
        guard let first = items.first else { send(["type": "loaded", "id": reqID, "ok": false]); return }

        guard await ensureAccess() else {
            send(["type": "needsSubscription"]); send(["type": "loaded", "id": reqID, "ok": false]); return
        }
        guard let firstID = await resolve(first), gen == generation else {
            if gen == generation { send(["type": "loaded", "id": reqID, "ok": false]) }
            return
        }
        queued = [(firstID, 0)]
        player.setQueue(with: MPMusicPlayerStoreQueueDescriptor(storeIDs: [firstID]))
        let ok: Bool = await withCheckedContinuation { cont in
            player.prepareToPlay { error in cont.resume(returning: error == nil) }
        }
        guard gen == generation else { return }
        if ok && autoplay { player.play() }
        send(["type": "loaded", "id": reqID, "ok": ok])
        sendState()
        guard ok else { return }

        // Hand the iPhone the next songs too, so it keeps going (and skips) from the lock screen.
        for (offset, it) in items.enumerated().dropFirst() {
            guard let id = await resolve(it) else { continue }
            guard gen == generation else { return }
            player.append(MPMusicPlayerStoreQueueDescriptor(storeIDs: [id]))
            queued.append((id, offset))
        }
    }

    private func resolve(_ it: [String: Any]) async -> String? {
        let title = it["title"] as? String ?? "", artist = it["artist"] as? String ?? ""
        let key = artist.lowercased() + "|" + title.lowercased()
        if let id = cache[key] { return id }
        guard let t = await Store.match(title: title, artist: artist), let id = t.storeID else { return nil }
        cache[key] = id
        return id
    }

    private func ensureAccess() async -> Bool {
        if SKCloudServiceController.authorizationStatus() == .notDetermined {
            _ = await withCheckedContinuation { cont in SKCloudServiceController.requestAuthorization { cont.resume(returning: $0) } }
        }
        guard SKCloudServiceController.authorizationStatus() == .authorized else { return false }
        let caps: SKCloudServiceCapability = await withCheckedContinuation { cont in
            SKCloudServiceController().requestCapabilities { c, _ in cont.resume(returning: c) }
        }
        return caps.contains(.musicCatalogPlayback)
    }

    // MARK: What the iPhone is doing → the page

    private func itemChanged() {
        guard let id = player.nowPlayingItem?.playbackStoreID, let q = queued.first(where: { $0.id == id }) else { return }
        send(["type": "track", "offset": q.offset])
        sendState()
    }

    private func stateChanged() {
        let s = player.playbackState
        if s == .stopped && lastState == .playing && !queued.isEmpty { send(["type": "ended"]) }
        lastState = s
        sendState()
    }

    private func sendState() {
        guard !queued.isEmpty, UIApplication.shared.applicationState == .active else { return }
        let t = player.currentPlaybackTime
        send(["type": "state", "t": t.isFinite ? t : 0, "d": player.nowPlayingItem?.playbackDuration ?? 0,
              "playing": player.playbackState == .playing])
    }

    private func sendRoute() {
        let r = OutputRoute.describe()
        send(["type": "route", "name": r.name, "kind": r.kind])
    }

    private func showRoutePicker() {
        guard let web else { return }
        if picker == nil {
            let p = AVRoutePickerView(frame: CGRect(x: 0, y: 0, width: 1, height: 1))
            p.alpha = 0.01
            web.addSubview(p)
            picker = p
        }
        (picker?.subviews.first { $0 is UIButton } as? UIButton)?.sendActions(for: .touchUpInside)
    }

    private func send(_ obj: [String: Any]) {
        guard let web, let data = try? JSONSerialization.data(withJSONObject: obj), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.__ziamNative && window.__ziamNative(\(json))", completionHandler: nil)
    }

    // Links to other sites open in Safari, not inside the app.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, action.navigationType == .linkActivated, url.host != WebRoot.home.host {
            UIApplication.shared.open(url); decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
}

extension OutputRoute {
    /// Name of the device the sound goes to, and which icon the page should draw.
    static func describe() -> (name: String, kind: String) {
        guard let out = AVAudioSession.sharedInstance().currentRoute.outputs.first else { return ("iPhone", "phone") }
        let n = out.portName, l = n.lowercased()
        switch out.portType {
        case .builtInSpeaker, .builtInReceiver: return ("iPhone", "phone")
        case .carAudio: return (n, "car")
        case .HDMI: return (n, "tv")
        case .headphones: return (n, "headphones")
        case .airPlay: return (n, l.contains("tv") ? "tv" : "speaker")
        case .bluetoothA2DP, .bluetoothLE, .bluetoothHFP:
            if l.contains("airpods") || l.contains("beats") { return (n, l.contains("max") ? "headphones" : "airpods") }
            if l.contains("car") || l.contains("auto") || l.contains("voiture") { return (n, "car") }
            return (n, "speaker")
        default: return (n, "speaker")
        }
    }
}
