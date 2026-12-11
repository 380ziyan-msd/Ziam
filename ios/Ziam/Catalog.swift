// Ziam for iPhone — the music catalogue, with Apple's free public services only (no developer account needed):
// iTunes Search for songs, albums and artists, Apple's public charts for the top songs and albums,
// Deezer's editors' TikTok playlists for "Viral on TikTok" (matched to Apple Music songs),
// and the iPhone's own library (MediaPlayer) for the listener's playlists, albums and songs.
import Foundation
import MediaPlayer
import StoreKit

/// A song: from the Apple Music catalogue (storeID) and/or the iPhone's library (item).
struct ZTrack: Identifiable, Hashable, Codable {
    let id: String
    var storeID: String?
    var title: String
    var artist: String
    var album: String?
    /// Artwork address with "{s}" where the size goes.
    var art: String?
    var duration: TimeInterval?
    var artistID: Int?
    var albumID: Int?
    var item: MPMediaItem? = nil

    enum CodingKeys: String, CodingKey { case id, storeID, title, artist, album, art, duration, artistID, albumID }
    static func == (a: ZTrack, b: ZTrack) -> Bool { a.id == b.id }
    func hash(into h: inout Hasher) { h.combine(id) }
    func artURL(_ points: CGFloat) -> URL? { Ziam.artURL(from: art, points) }
}

extension ZTrack {
    init(item: MPMediaItem) {
        let sid = item.playbackStoreID
        self.init(id: "lib-\(item.persistentID)", storeID: sid.isEmpty || sid == "0" ? nil : sid,
                  title: item.title ?? "", artist: item.artist ?? item.albumArtist ?? "", album: item.albumTitle,
                  art: nil, duration: item.playbackDuration, artistID: nil, albumID: nil, item: item)
    }
}

struct ZAlbum: Identifiable, Hashable {
    let id: Int
    var title: String
    var artist: String
    var art: String?
    var year: String?
    var artistID: Int?
}

struct ZArtist: Identifiable, Hashable {
    let id: Int
    var name: String
    var art: String?
}

/// A playlist or album from the iPhone's library.
struct LibCollection: Identifiable, Hashable {
    let id: UInt64
    let title: String
    let subtitle: String?
    let collection: MPMediaItemCollection
    static func == (a: LibCollection, b: LibCollection) -> Bool { a.id == b.id }
    func hash(into h: inout Hasher) { h.combine(id) }
    var tracks: [ZTrack] { collection.items.map(ZTrack.init(item:)) }
    var cover: MPMediaItem? { collection.representativeItem ?? collection.items.first }
}

/// Apple's artwork address at the right size for the screen.
func artURL(from template: String?, _ points: CGFloat) -> URL? {
    guard let template else { return nil }
    let px = points * 3 <= 200 ? 200 : points * 3 <= 400 ? 400 : points * 3 <= 700 ? 700 : 1000
    return URL(string: template.replacingOccurrences(of: "{s}", with: "\(px)x\(px)bb"))
}

enum Store {
    /// The listener's Apple Music country (two letters, lower case).
    nonisolated(unsafe) static var country: String = (Locale.current.region?.identifier ?? "FR").lowercased()

    static func loadCountry() async {
        let code: String? = await withCheckedContinuation { c in
            SKCloudServiceController().requestStorefrontCountryCode { code, _ in c.resume(returning: code) }
        }
        if let code, code.count == 2 { country = code.lowercased() }
    }

    private static func json(_ url: URL?) async -> Any? {
        guard let url, let (data, resp) = try? await URLSession.shared.data(from: url),
              (resp as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return try? JSONSerialization.jsonObject(with: data)
    }

    private static func itunes(_ path: String, _ query: [String: String]) async -> [[String: Any]] {
        var c = URLComponents(string: "https://itunes.apple.com/\(path)")!
        c.queryItems = query.map { URLQueryItem(name: $0.key, value: $0.value) } + [URLQueryItem(name: "country", value: country)]
        return ((await json(c.url)) as? [String: Any])?["results"] as? [[String: Any]] ?? []
    }

    private static func template(_ s: Any?) -> String? {
        (s as? String)?.replacingOccurrences(of: "100x100bb", with: "{s}")
    }

    private static func int(_ v: Any?) -> Int? { (v as? Int) ?? (v as? String).flatMap(Int.init) }

    static func track(_ r: [String: Any]) -> ZTrack? {
        guard (r["kind"] as? String) == "song", let id = int(r["trackId"]), let title = r["trackName"] as? String else { return nil }
        if (r["isStreamable"] as? Bool) == false { return nil }
        return ZTrack(id: "am-\(id)", storeID: String(id), title: title, artist: r["artistName"] as? String ?? "",
                      album: r["collectionName"] as? String, art: template(r["artworkUrl100"]),
                      duration: (r["trackTimeMillis"] as? Double).map { $0 / 1000 }, artistID: int(r["artistId"]), albumID: int(r["collectionId"]))
    }

    static func album(_ r: [String: Any]) -> ZAlbum? {
        guard let id = int(r["collectionId"]), let title = r["collectionName"] as? String else { return nil }
        return ZAlbum(id: id, title: title, artist: r["artistName"] as? String ?? "", art: template(r["artworkUrl100"]),
                      year: (r["releaseDate"] as? String).map { String($0.prefix(4)) }, artistID: int(r["artistId"]))
    }

    /// Songs for a search, and the artists and albums they come from.
    static func search(_ term: String) async -> (songs: [ZTrack], artists: [ZArtist], albums: [ZAlbum]) {
        let rows = await itunes("search", ["term": term, "media": "music", "entity": "song", "limit": "50"])
        let songs = rows.compactMap(track)
        var artists: [ZArtist] = [], albums: [ZAlbum] = [], seenA = Set<Int>(), seenB = Set<Int>()
        for (r, s) in zip(rows.filter { track($0) != nil }, songs) {
            if let a = s.artistID, seenA.insert(a).inserted { artists.append(ZArtist(id: a, name: s.artist, art: s.art)) }
            if let b = s.albumID, seenB.insert(b).inserted, let al = album(r) { albums.append(al) }
        }
        return (songs, Array(artists.prefix(8)), Array(albums.prefix(14)))
    }

    static func albumTracks(_ id: Int) async -> [ZTrack] {
        let rows = await itunes("lookup", ["id": String(id), "entity": "song", "limit": "200"])
        let sorted = rows.filter { ($0["kind"] as? String) == "song" }.sorted {
            (int($0["discNumber"]) ?? 1, int($0["trackNumber"]) ?? 0) < (int($1["discNumber"]) ?? 1, int($1["trackNumber"]) ?? 0)
        }
        return sorted.compactMap(track)
    }

    static func artist(_ id: Int) async -> (top: [ZTrack], albums: [ZAlbum]) {
        async let s = itunes("lookup", ["id": String(id), "entity": "song", "limit": "25"])
        async let a = itunes("lookup", ["id": String(id), "entity": "album", "limit": "30"])
        let (ss, aa) = await (s, a)
        let albums = aa.filter { ($0["wrapperType"] as? String) == "collection" }.compactMap(album)
            .sorted { ($0.year ?? "") > ($1.year ?? "") }
        return (ss.compactMap(track), albums)
    }

    private static func chart(_ kind: String, _ n: Int) async -> [[String: Any]] {
        let url = URL(string: "https://rss.marketingtools.apple.com/api/v2/\(country)/music/most-played/\(n)/\(kind).json")
        return (((await json(url)) as? [String: Any])?["feed"] as? [String: Any])?["results"] as? [[String: Any]] ?? []
    }

    static func topSongs() async -> [ZTrack] {
        await chart("songs", 50).compactMap { r in
            guard let id = r["id"] as? String, let name = r["name"] as? String else { return nil }
            return ZTrack(id: "am-\(id)", storeID: id, title: name, artist: r["artistName"] as? String ?? "", album: nil,
                          art: template(r["artworkUrl100"]), duration: nil, artistID: int(r["artistId"]), albumID: nil)
        }
    }

    static func topAlbums() async -> [ZAlbum] {
        await chart("albums", 25).compactMap { r in
            guard let id = int(r["id"]), let name = r["name"] as? String else { return nil }
            return ZAlbum(id: id, title: name, artist: r["artistName"] as? String ?? "", art: template(r["artworkUrl100"]),
                          year: (r["releaseDate"] as? String).map { String($0.prefix(4)) }, artistID: int(r["artistId"]))
        }
    }

    // MARK: Viral on TikTok

    private static let viralLists: [String: Int] = [
        "fr": 1082651151, "be": 1082651151, "ch": 1082651151, "de": 8740958602, "at": 8740958602,
        "br": 1403652247, "mx": 7560269622, "ar": 7560269622, "co": 7560269622, "es": 7560269622,
    ]

    private static func fold(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil).filter { $0.isLetter || $0.isNumber }
    }

    /// The songs blowing up on TikTok right now, as Apple Music songs (kept for 6 hours).
    static func viral() async -> [ZTrack] {
        let key = "ziam.viral.\(country)", d = UserDefaults.standard
        if let at = d.object(forKey: key + ".at") as? Date, Date().timeIntervalSince(at) < 6 * 3600,
           let data = d.data(forKey: key), let saved = try? JSONDecoder().decode([ZTrack].self, from: data), !saved.isEmpty {
            return saved
        }
        let list = viralLists[country] ?? 4403076402
        let url = URL(string: "https://api.deezer.com/playlist/\(list)/tracks?limit=30")
        let rows = (((await json(url)) as? [String: Any])?["data"] as? [[String: Any]] ?? [])
            .filter { ($0["readable"] as? Bool) != false }
            .prefix(18)
        let wanted: [(Int, String, String)] = rows.enumerated().compactMap { i, r in
            guard let title = (r["title_short"] as? String) ?? (r["title"] as? String),
                  let artist = (r["artist"] as? [String: Any])?["name"] as? String else { return nil }
            return (i, title, artist)
        }
        var found: [Int: ZTrack] = [:]
        // A few at a time, so Apple's search service is never flooded.
        for chunk in stride(from: 0, to: wanted.count, by: 4).map({ Array(wanted[$0..<min($0 + 4, wanted.count)]) }) {
            await withTaskGroup(of: (Int, ZTrack?).self) { g in
                for (i, title, artist) in chunk { g.addTask { (i, await match(title: title, artist: artist)) } }
                for await (i, t) in g { if let t { found[i] = t } }
            }
        }
        var seen = Set<String>()
        let songs = found.keys.sorted().compactMap { found[$0] }.filter { seen.insert($0.id).inserted }
        if !songs.isEmpty, let data = try? JSONEncoder().encode(songs) {
            d.set(data, forKey: key); d.set(Date(), forKey: key + ".at")
        }
        return songs
    }

    private static func match(title: String, artist: String) async -> ZTrack? {
        let rows = await itunes("search", ["term": "\(artist) \(title)", "media": "music", "entity": "song", "limit": "5"])
        let songs = rows.compactMap(track)
        let a = fold(artist), t = fold(title)
        let start = String(t.prefix(6))
        // Same song only: the title must match, and the artist must be the same (or a featured one).
        return songs.first { s in
            let sa = fold(s.artist), st = fold(s.title)
            return (sa.contains(a) || a.contains(sa)) && (st.hasPrefix(start) || t.hasPrefix(String(st.prefix(6))))
        }
    }

    // MARK: The iPhone's library

    static func library() -> (playlists: [LibCollection], albums: [LibCollection], songs: [ZTrack]) {
        let playlists = (MPMediaQuery.playlists().collections ?? []).compactMap { c -> LibCollection? in
            guard let p = c as? MPMediaPlaylist, p.count > 0 else { return nil }
            return LibCollection(id: p.persistentID, title: p.name ?? "", subtitle: p.descriptionText, collection: p)
        }
        let albums = (MPMediaQuery.albums().collections ?? []).compactMap { c -> LibCollection? in
            guard let r = c.representativeItem else { return nil }
            return LibCollection(id: r.albumPersistentID, title: r.albumTitle ?? "", subtitle: r.albumArtist ?? r.artist, collection: c)
        }
        let songs = (MPMediaQuery.songs().items ?? []).map(ZTrack.init(item:))
        return (playlists, albums, songs)
    }

    static func recentlyAdded(_ n: Int = 20) -> [ZTrack] {
        let items = (MPMediaQuery.songs().items ?? []).sorted { $0.dateAdded > $1.dateAdded }
        return items.prefix(n).map(ZTrack.init(item:))
    }
}
