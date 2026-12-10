// Ziam for iPhone — app state, Apple Music access and the player.
// Full songs come from the listener's Apple Music subscription through MusicKit's ApplicationMusicPlayer:
// they keep playing in the background and on the Lock Screen, with the system's controls.
import SwiftUI
import MusicKit
import Combine

extension Color {
    static let zAccent = Color(red: 0.039, green: 0.518, blue: 1.0)
    static let zBack = Color(red: 0.02, green: 0.02, blue: 0.025)
}

@MainActor
final class AppModel: ObservableObject {
    @Published var auth: MusicAuthorization.Status = MusicAuthorization.currentStatus
    @Published var canPlay = false
    @Published var canSubscribe = false
    @Published var showOffer = false
    @Published var showNowPlaying = false
    @Published var message: String?

    let player = ApplicationMusicPlayer.shared
    private var watching = false

    init() { if auth == .authorized { watchSubscription() } }

    func requestAccess() async {
        auth = await MusicAuthorization.request()
        if auth == .authorized { watchSubscription() }
    }

    private func watchSubscription() {
        if watching { return }
        watching = true
        Task {
            for await sub in MusicSubscription.subscriptionUpdates {
                canPlay = sub.canPlayCatalogContent
                canSubscribe = sub.canBecomeSubscriber
            }
        }
    }

    /// Plays a list of songs (or tracks), starting at one of them.
    func play<S: Sequence, T: PlayableMusicItem>(_ items: S, startingAt item: T? = nil, shuffle: Bool = false) where S.Element == T {
        guard canPlay else {
            if canSubscribe { showOffer = true } else { message = String(localized: "An Apple Music subscription is needed to play full songs.") }
            return
        }
        player.state.shuffleMode = shuffle ? .songs : .off
        player.queue = ApplicationMusicPlayer.Queue(for: items, startingAt: item)
        Task {
            do { try await player.play() } catch { message = error.localizedDescription }
        }
    }

    func play(station: Station) { play([station], startingAt: station) }
}

/// Live view of the player for the mini player and Now Playing (time is polled, the rest is observed).
@MainActor
final class NowPlaying: ObservableObject {
    static let shared = NowPlaying()
    let player = ApplicationMusicPlayer.shared
    @Published var time: TimeInterval = 0
    private var bag = Set<AnyCancellable>()
    private var timer: Timer?

    private init() {
        player.state.objectWillChange.sink { [weak self] _ in DispatchQueue.main.async { self?.objectWillChange.send() } }.store(in: &bag)
        player.queue.objectWillChange.sink { [weak self] _ in DispatchQueue.main.async { self?.objectWillChange.send() } }.store(in: &bag)
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self else { return }
                let t = self.player.playbackTime
                if abs(t - self.time) > 0.05 { self.time = t }
            }
        }
    }

    var entry: MusicPlayer.Queue.Entry? { player.queue.currentEntry }
    var isPlaying: Bool { player.state.playbackStatus == .playing }
    var title: String { entry?.title ?? "" }
    var artist: String { entry?.subtitle ?? "" }
    var artwork: Artwork? { entry?.artwork }
    var song: Song? { if case .song(let s)? = entry?.item { return s }; return nil }
    var duration: TimeInterval { song?.duration ?? 0 }
    var currentID: MusicItemID? {
        switch entry?.item {
        case .song(let s)?: return s.id
        case .musicVideo(let v)?: return v.id
        default: return nil
        }
    }
    var shuffleOn: Bool { player.state.shuffleMode == .songs }
    var repeatMode: MusicPlayer.RepeatMode { player.state.repeatMode ?? .none }

    func toggle() {
        if isPlaying { player.pause() } else { Task { try? await player.play() } }
    }
    func next() { Task { try? await player.skipToNextEntry() } }
    func previous() {
        if time > 3 { player.restartCurrentEntry() } else { Task { try? await player.skipToPreviousEntry() } }
    }
    func seek(_ t: TimeInterval) { player.playbackTime = t; time = t }
    func toggleShuffle() { player.state.shuffleMode = shuffleOn ? .off : .songs }
    func cycleRepeat() {
        switch repeatMode {
        case .none: player.state.repeatMode = .all
        case .all: player.state.repeatMode = .one
        default: player.state.repeatMode = MusicPlayer.RepeatMode.none
        }
    }
    func jump(to entry: MusicPlayer.Queue.Entry) {
        player.queue.currentEntry = entry
        Task { try? await player.play() }
    }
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
