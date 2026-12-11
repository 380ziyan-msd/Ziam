// Ziam for iPhone — app state, Apple Music access and the player.
// Full songs come from the listener's Apple Music subscription through the iPhone's own music player
// (MediaPlayer's application queue player): they keep playing in the background and on the Lock Screen,
// with the system's controls. It needs no developer account, only the listener's permission.
import SwiftUI
import MediaPlayer
import StoreKit
import Combine

extension Color {
    static let zAccent = Color(red: 0.039, green: 0.518, blue: 1.0)
    static let zBack = Color(red: 0.02, green: 0.02, blue: 0.025)
}

@MainActor
final class AppModel: ObservableObject {
    @Published var auth: MPMediaLibraryAuthorizationStatus = MPMediaLibrary.authorizationStatus()
    @Published var canPlay = false
    @Published var canSubscribe = false
    @Published var capsKnown = false
    @Published var showNowPlaying = false
    @Published var message: String?

    var authorized: Bool { auth == .authorized }

    init() { if authorized { Task { await refresh() } } }

    func requestAccess() async {
        auth = await withCheckedContinuation { c in MPMediaLibrary.requestAuthorization { c.resume(returning: $0) } }
        if authorized { await refresh() }
    }

    /// What the listener's Apple Music account can do, and its country.
    func refresh() async {
        let caps: SKCloudServiceCapability? = await withCheckedContinuation { c in
            SKCloudServiceController().requestCapabilities { caps, err in c.resume(returning: err == nil ? caps : nil) }
        }
        if let caps {
            canPlay = caps.contains(.musicCatalogPlayback)
            canSubscribe = caps.contains(.musicCatalogSubscriptionEligible)
            capsKnown = true
        }
        await Store.loadCountry()
    }

    /// Plays songs, starting at one of them.
    func play(_ tracks: [ZTrack], startingAt start: ZTrack? = nil, shuffle: Bool = false) {
        guard !tracks.isEmpty else { return }
        let needsCatalog = tracks.contains { $0.item == nil }
        if needsCatalog && capsKnown && !canPlay {
            if canSubscribe { showOffer() } else { message = String(localized: "An Apple Music subscription is needed to play full songs.") }
            return
        }
        NowPlaying.shared.start(tracks, at: start, shuffle: shuffle) { [weak self] in
            self?.message = String(localized: "This song can’t be played right now.")
        }
    }

    /// Apple's own "Try Apple Music" sheet.
    func showOffer() {
        let vc = SKCloudServiceSetupViewController()
        vc.load(options: [.action: SKCloudServiceSetupAction.subscribe, .messageIdentifier: SKCloudServiceSetupMessageIdentifier.playMusic]) { ok, _ in
            guard ok else { return }
            DispatchQueue.main.async {
                let root = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.rootViewController }.first
                var top = root
                while let p = top?.presentedViewController { top = p }
                top?.present(vc, animated: true)
            }
        }
    }
}

/// The player and what it's playing, for the mini player and Now Playing.
@MainActor
final class NowPlaying: ObservableObject {
    static let shared = NowPlaying()
    let player = MPMusicPlayerController.applicationQueuePlayer
    @Published var time: TimeInterval = 0
    @Published private(set) var queue: [ZTrack] = []
    @Published private(set) var current: ZTrack?
    @Published private(set) var isPlaying = false
    @Published private(set) var shuffleOn = false
    @Published private(set) var repeatMode: MPMusicRepeatMode = .none
    private var bag = Set<AnyCancellable>()
    private var timer: Timer?

    private init() {
        player.beginGeneratingPlaybackNotifications()
        let nc = NotificationCenter.default
        nc.publisher(for: .MPMusicPlayerControllerNowPlayingItemDidChange, object: player)
            .merge(with: nc.publisher(for: .MPMusicPlayerControllerPlaybackStateDidChange, object: player))
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in self?.sync() }
            .store(in: &bag)
        shuffleOn = player.shuffleMode == .songs
        repeatMode = player.repeatMode == .default ? .none : player.repeatMode
        sync()
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.current != nil else { return }
                let t = self.player.currentPlaybackTime
                if t.isFinite, abs(t - self.time) > 0.05 { self.time = t }
            }
        }
    }

    private func sync() {
        isPlaying = player.playbackState == .playing
        guard let item = player.nowPlayingItem else { return }
        let sid = item.playbackStoreID
        if let t = queue.first(where: { ($0.storeID != nil && $0.storeID == sid) || $0.item?.persistentID == item.persistentID && item.persistentID != 0 }) {
            if current?.id != t.id { current = t }
        } else if current?.storeID != sid || sid.isEmpty {
            var t = ZTrack(item: item)
            if t.title.isEmpty, let c = current { t = c }
            current = t
        }
    }

    func start(_ tracks: [ZTrack], at start: ZTrack?, shuffle: Bool, failed: @escaping () -> Void) {
        queue = tracks
        if tracks.allSatisfy({ $0.item != nil }) {
            let d = MPMusicPlayerMediaItemQueueDescriptor(itemCollection: MPMediaItemCollection(items: tracks.compactMap(\.item)))
            d.startItem = start?.item
            player.setQueue(with: d)
        } else {
            let d = MPMusicPlayerStoreQueueDescriptor(storeIDs: tracks.compactMap(\.storeID))
            d.startItemID = start?.storeID
            player.setQueue(with: d)
        }
        player.shuffleMode = shuffle ? .songs : .off
        shuffleOn = shuffle
        current = start ?? (shuffle ? nil : tracks.first)
        time = 0
        player.prepareToPlay { [weak self] error in
            DispatchQueue.main.async {
                if error != nil { failed(); return }
                self?.player.play()
                self?.sync()
            }
        }
    }

    var title: String { current?.title ?? "" }
    var artist: String { current?.artist ?? "" }
    var currentID: String? { current?.id }
    var duration: TimeInterval {
        let d = player.nowPlayingItem?.playbackDuration ?? 0
        return d > 0 ? d : current?.duration ?? 0
    }

    func toggle() { if isPlaying { player.pause() } else { player.play() } }
    func next() { player.skipToNextItem() }
    func previous() { if time > 3 { player.skipToBeginning() } else { player.skipToPreviousItem() } }
    func seek(_ t: TimeInterval) { player.currentPlaybackTime = t; time = t }
    func toggleShuffle() { shuffleOn.toggle(); player.shuffleMode = shuffleOn ? .songs : .off }
    func cycleRepeat() {
        switch repeatMode {
        case .none: repeatMode = .all
        case .all: repeatMode = .one
        default: repeatMode = .none
        }
        player.repeatMode = repeatMode
    }
    func jump(to t: ZTrack) { start(queue, at: t, shuffle: false) {} }
}

// MARK: - Lyrics (LRCLIB, the open lyrics library)

struct LyricLine: Identifiable, Equatable { let id: Int; let time: TimeInterval; let text: String }

struct LyricsResult: Equatable { var synced: [LyricLine] = []; var plain: String? }

enum LyricsService {
    private static var cache: [String: LyricsResult] = [:]

    static func fetch(title: String, artist: String, album: String?, duration: TimeInterval) async -> LyricsResult {
        let key = "\(artist)|\(title)"
        if let hit = cache[key] { return hit }
        var c = URLComponents(string: "https://lrclib.net/api/get")!
        c.queryItems = [URLQueryItem(name: "track_name", value: title), URLQueryItem(name: "artist_name", value: artist)]
        if let album, !album.isEmpty { c.queryItems?.append(URLQueryItem(name: "album_name", value: album)) }
        if duration > 0 { c.queryItems?.append(URLQueryItem(name: "duration", value: String(Int(duration.rounded())))) }
        var result = LyricsResult()
        if let url = c.url, let (data, resp) = try? await URLSession.shared.data(from: url),
           (resp as? HTTPURLResponse)?.statusCode == 200,
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            if let synced = obj["syncedLyrics"] as? String { result.synced = parse(synced) }
            result.plain = obj["plainLyrics"] as? String
        }
        cache[key] = result
        return result
    }

    static func parse(_ lrc: String) -> [LyricLine] {
        var out: [LyricLine] = []
        for raw in lrc.split(separator: "\n") {
            let line = String(raw)
            guard line.hasPrefix("["), let close = line.firstIndex(of: "]") else { continue }
            let stamp = line[line.index(after: line.startIndex)..<close].split(separator: ":")
            guard stamp.count == 2, let m = Double(stamp[0]), let s = Double(stamp[1]) else { continue }
            let text = line[line.index(after: close)...].trimmingCharacters(in: .whitespaces)
            out.append(LyricLine(id: out.count, time: m * 60 + s, text: text))
        }
        return out
    }
}

func timeString(_ t: TimeInterval) -> String {
    guard t.isFinite, t >= 0 else { return "0:00" }
    let s = Int(t)
    return String(format: "%d:%02d", s / 60, s % 60)
}
