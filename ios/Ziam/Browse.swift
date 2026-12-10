import SwiftUI
import MusicKit

// MARK: - Home

struct HomeView: View {
    @EnvironmentObject var model: AppModel
    @State private var viral: [Playlist] = []
    @State private var recs: [MusicPersonalRecommendation] = []
    @State private var top: [Song] = []
    @State private var loaded = false

    private var greeting: Text {
        let h = Calendar.current.component(.hour, from: Date())
        return h < 5 ? Text("Good night") : h < 12 ? Text("Good morning") : h < 18 ? Text("Good afternoon") : Text("Good evening")
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                VStack(alignment: .leading, spacing: 4) {
                    greeting.font(.subheadline.weight(.semibold)).foregroundStyle(.secondary).textCase(.uppercase)
                    Text("Feel every note in Ziam.").font(.system(size: 34, weight: .bold))
                }
                .padding(.horizontal, 20).padding(.top, 8)

                if !loaded { LoadingView() }

                if !viral.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: Text("Viral on TikTok"), subtitle: Text("The songs blowing up right now"))
                        ScrollView(.horizontal, showsIndicators: false) {
                            LazyHStack(alignment: .top, spacing: 14) {
                                ForEach(Array(viral.enumerated()), id: \.element.id) { i, p in
                                    NavigationLink(value: p) { Tile(artwork: p.artwork, title: p.name, subtitle: p.curatorName, badge: i < 3 ? "🔥" : nil) }
                                        .buttonStyle(.plain)
                                }
                            }
                            .padding(.horizontal, 20)
                        }
                    }
                }

                ForEach(recs) { rec in
                    if !rec.items.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionHeader(title: Text(verbatim: rec.title ?? ""))
                            ScrollView(.horizontal, showsIndicators: false) {
                                LazyHStack(alignment: .top, spacing: 14) {
                                    ForEach(rec.items) { item in RecTile(item: item) }
                                }
                                .padding(.horizontal, 20)
                            }
                        }
                    }
                }

                if !top.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        SectionHeader(title: Text("Top Songs"), subtitle: Text("Most played on Apple Music"))
                        LazyVStack(spacing: 0) {
                            ForEach(Array(top.prefix(25).enumerated()), id: \.element.id) { i, s in
                                Button { model.play(top, startingAt: s) } label: {
                                    SongRow(id: s.id, artwork: s.artwork, title: s.title, subtitle: s.artistName, duration: s.duration)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
            .padding(.bottom, 24)
        }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { if !loaded { await load() } }
    }

    private func load() async {
        async let v = Self.loadViral()
        async let r = Self.loadRecs()
        async let t = Self.loadTop()
        let (vv, rr, tt) = await (v, r, t)
        viral = vv; recs = rr; top = tt; loaded = true
    }

    static func loadViral() async -> [Playlist] {
        var req = MusicCatalogSearchRequest(term: "TikTok", types: [Playlist.self])
        req.limit = 12
        guard let res = try? await req.response() else { return [] }
        let all = Array(res.playlists)
        return all.filter { $0.curatorName == "Apple Music" } + all.filter { $0.curatorName != "Apple Music" }
    }

    static func loadRecs() async -> [MusicPersonalRecommendation] {
        let req = MusicPersonalRecommendationsRequest()
        guard let res = try? await req.response() else { return [] }
        return Array(res.recommendations.prefix(6))
    }

    static func loadTop() async -> [Song] {
        let req = MusicCatalogChartsRequest(kinds: [.mostPlayed], types: [Song.self])
        guard let res = try? await req.response() else { return [] }
        return Array(res.songCharts.first?.items ?? [])
    }
}

struct RecTile: View {
    @EnvironmentObject var model: AppModel
    let item: MusicPersonalRecommendation.Item
    var body: some View {
        switch item {
        case .album(let a):
            NavigationLink(value: a) { Tile(artwork: a.artwork, title: a.title, subtitle: a.artistName) }.buttonStyle(.plain)
        case .playlist(let p):
            NavigationLink(value: p) { Tile(artwork: p.artwork, title: p.name, subtitle: p.curatorName) }.buttonStyle(.plain)
        case .station(let s):
            Button { model.play(station: s) } label: { Tile(artwork: s.artwork, title: s.name, subtitle: String(localized: "Station")) }.buttonStyle(.plain)
        @unknown default:
            EmptyView()
        }
    }
}

// MARK: - Search

struct SearchView: View {
    @EnvironmentObject var model: AppModel
    @State private var query = ""
    @State private var songs: [Song] = []
    @State private var albums: [Album] = []
    @State private var artists: [Artist] = []
    @State private var playlists: [Playlist] = []
    @State private var searching = false
    private let ideas = ["Aya Nakamura", "Werenoi", "Tiakola", "Drake", "Rap français", "Afrobeats", "Chill", "Hits 2026"]

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 26) {
                if query.trimmingCharacters(in: .whitespaces).isEmpty {
                    SectionHeader(title: Text("Try"))
                    FlowChips(items: ideas) { query = $0 }.padding(.horizontal, 20)
                } else if searching && songs.isEmpty {
                    LoadingView()
                } else if !searching && songs.isEmpty && albums.isEmpty && artists.isEmpty {
                    EmptyNote(icon: "magnifyingglass", text: "No results")
                } else {
                    if !artists.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            LazyHStack(spacing: 16) {
                                ForEach(artists) { a in
                                    NavigationLink(value: a) {
                                        VStack(spacing: 6) {
                                            Art(artwork: a.artwork, size: 92, radius: 46)
                                            Text(a.name).font(.caption.weight(.semibold)).lineLimit(1)
                                        }.frame(width: 96)
                                    }.buttonStyle(.plain)
                                }
                            }.padding(.horizontal, 20)
                        }
                    }
                    if !songs.isEmpty {
                        SectionHeader(title: Text("Songs"))
                        ForEach(songs) { s in
                            Button { model.play(songs, startingAt: s) } label: {
                                SongRow(id: s.id, artwork: s.artwork, title: s.title, subtitle: s.artistName, duration: s.duration)
                            }.buttonStyle(.plain)
                        }
                    }
                    if !albums.isEmpty {
                        SectionHeader(title: Text("Albums"))
                        HRow(items: albums) { a in Tile(artwork: a.artwork, title: a.title, subtitle: a.artistName) }
                    }
                    if !playlists.isEmpty {
                        SectionHeader(title: Text("Playlists"))
                        HRow(items: playlists) { p in Tile(artwork: p.artwork, title: p.name, subtitle: p.curatorName) }
                    }
                }
            }
            .padding(.vertical, 12)
        }
        .navigationTitle(Text("Search"))
        .searchable(text: $query, prompt: Text("Songs, artists, albums"))
        .task(id: query) {
            try? await Task.sleep(for: .milliseconds(350))
            guard !Task.isCancelled else { return }
            await search()
        }
    }

    private func search() async {
        let term = query.trimmingCharacters(in: .whitespaces)
        guard !term.isEmpty else { songs = []; albums = []; artists = []; playlists = []; return }
        searching = true
        defer { searching = false }
        var req = MusicCatalogSearchRequest(term: term, types: [Song.self, Album.self, Artist.self, Playlist.self])
        req.limit = 25
        guard let res = try? await req.response(), term == query.trimmingCharacters(in: .whitespaces) else { return }
        songs = Array(res.songs); albums = Array(res.albums); artists = Array(res.artists.prefix(10)); playlists = Array(res.playlists.prefix(12))
    }
}

struct FlowChips: View {
    let items: [String]
    let tap: (String) -> Void
    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 10)], alignment: .leading, spacing: 10) {
            ForEach(items, id: \.self) { s in
                Button { tap(s) } label: {
                    Text(s).font(.subheadline.weight(.semibold)).lineLimit(1).frame(maxWidth: .infinity).padding(.vertical, 12)
                        .background(.ultraThinMaterial, in: Capsule())
                }.buttonStyle(.plain)
            }
        }
    }
}

// MARK: - Library

struct LibraryView: View {
    enum Kind: String, CaseIterable { case playlists, albums, songs }
    @EnvironmentObject var model: AppModel
    @State private var kind: Kind = .playlists
    @State private var playlists: [Playlist] = []
    @State private var albums: [Album] = []
    @State private var songs: [Song] = []
    @State private var loaded = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Picker("", selection: $kind) {
                    Text("Playlists").tag(Kind.playlists)
                    Text("Albums").tag(Kind.albums)
                    Text("Songs").tag(Kind.songs)
                }
                .pickerStyle(.segmented).padding(.horizontal, 20)

                if !loaded { LoadingView() }
                switch kind {
                case .playlists:
                    if loaded && playlists.isEmpty { EmptyNote(icon: "music.note.list", text: "Your Apple Music playlists appear here.") }
                    Grid2(items: playlists) { p, w in Tile(artwork: p.artwork, title: p.name, subtitle: p.curatorName, size: w) }
                case .albums:
                    if loaded && albums.isEmpty { EmptyNote(icon: "square.stack", text: "Albums you add in Apple Music appear here.") }
                    Grid2(items: albums) { a, w in Tile(artwork: a.artwork, title: a.title, subtitle: a.artistName, size: w) }
                case .songs:
                    if loaded && songs.isEmpty { EmptyNote(icon: "music.note", text: "Songs you add in Apple Music appear here.") }
                    if !songs.isEmpty {
                        PlayButtons(play: { model.play(songs) }, shuffle: { model.play(songs, shuffle: true) })
                    }
                    LazyVStack(spacing: 0) {
                        ForEach(songs) { s in
                            Button { model.play(songs, startingAt: s) } label: {
                                SongRow(id: s.id, artwork: s.artwork, title: s.title, subtitle: s.artistName, duration: s.duration)
                            }.buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(.vertical, 12)
        }
        .navigationTitle(Text("Library"))
        .refreshable { await load() }
        .task { if !loaded { await load() } }
    }

    private func load() async {
        let p: MusicLibraryRequest<Playlist> = { var r = MusicLibraryRequest<Playlist>(); r.limit = 200; return r }()
        let a: MusicLibraryRequest<Album> = { var r = MusicLibraryRequest<Album>(); r.limit = 200; return r }()
        let s: MusicLibraryRequest<Song> = { var r = MusicLibraryRequest<Song>(); r.limit = 300; return r }()
        async let pr = try? p.response()
        async let ar = try? a.response()
        async let sr = try? s.response()
        let (pp, aa, ss) = await (pr, ar, sr)
        playlists = pp.map { Array($0.items) } ?? []
        albums = aa.map { Array($0.items) } ?? []
        songs = ss.map { Array($0.items) } ?? []
        loaded = true
    }
}

// MARK: - Album, playlist, artist

struct CollectionHeader: View {
    let artwork: Artwork?
    let title: String
    let subtitle: String?
    var body: some View {
        VStack(spacing: 10) {
            Art(artwork: artwork, size: 250, radius: 20).shadow(color: .black.opacity(0.5), radius: 30, y: 18)
            Text(title).font(.title2.bold()).multilineTextAlignment(.center)
            if let subtitle { Text(subtitle).font(.headline).foregroundStyle(Color.zAccent).multilineTextAlignment(.center) }
        }
        .padding(.horizontal, 24).padding(.top, 8)
    }
}

struct AlbumView: View {
    @EnvironmentObject var model: AppModel
    let album: Album
    @State private var tracks: [Track] = []
    @State private var loaded = false
    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                CollectionHeader(artwork: album.artwork, title: album.title, subtitle: album.artistName)
                PlayButtons(play: { model.play(tracks) }, shuffle: { model.play(tracks, shuffle: true) })
                if !loaded { LoadingView() }
                LazyVStack(spacing: 0) {
                    ForEach(Array(tracks.enumerated()), id: \.element.id) { i, t in
                        Button { model.play(tracks, startingAt: t) } label: {
                            SongRow(id: t.id, artwork: nil, title: t.title, subtitle: nil, duration: t.duration, number: i + 1)
                        }.buttonStyle(.plain)
                    }
                }
            }
            .padding(.bottom, 20)
        }
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if let full = try? await album.with([.tracks]) { tracks = Array(full.tracks ?? []) }
            loaded = true
        }
    }
}

struct PlaylistView: View {
    @EnvironmentObject var model: AppModel
    let playlist: Playlist
    @State private var tracks: [Track] = []
    @State private var loaded = false
    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                CollectionHeader(artwork: playlist.artwork, title: playlist.name, subtitle: playlist.curatorName)
                PlayButtons(play: { model.play(tracks) }, shuffle: { model.play(tracks, shuffle: true) })
                if !loaded { LoadingView() }
                LazyVStack(spacing: 0) {
                    ForEach(tracks) { t in
                        Button { model.play(tracks, startingAt: t) } label: {
                            SongRow(id: t.id, artwork: t.artwork, title: t.title, subtitle: t.artistName, duration: t.duration)
                        }.buttonStyle(.plain)
                    }
                }
            }
            .padding(.bottom, 20)
        }
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if let full = try? await playlist.with([.tracks]) { tracks = Array(full.tracks ?? []) }
            loaded = true
        }
    }
}

struct ArtistView: View {
    @EnvironmentObject var model: AppModel
    let artist: Artist
    @State private var top: [Song] = []
    @State private var albums: [Album] = []
    @State private var loaded = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(spacing: 10) {
                    Art(artwork: artist.artwork, size: 190, radius: 95).shadow(color: .black.opacity(0.5), radius: 26, y: 14)
                    Text(artist.name).font(.largeTitle.bold()).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                PlayButtons(play: { model.play(top) }, shuffle: { model.play(top, shuffle: true) })
                if !loaded { LoadingView() }
                if !top.isEmpty {
                    SectionHeader(title: Text("Top Songs"))
                    LazyVStack(spacing: 0) {
                        ForEach(top.prefix(10)) { s in
                            Button { model.play(top, startingAt: s) } label: {
                                SongRow(id: s.id, artwork: s.artwork, title: s.title, subtitle: s.albumTitle, duration: s.duration)
                            }.buttonStyle(.plain)
                        }
                    }
                }
                if !albums.isEmpty {
                    SectionHeader(title: Text("Albums"))
                    ScrollView(.horizontal, showsIndicators: false) {
                        LazyHStack(alignment: .top, spacing: 14) {
                            ForEach(albums) { a in
                                NavigationLink(value: a) { Tile(artwork: a.artwork, title: a.title, subtitle: a.releaseDate.map { String(Calendar.current.component(.year, from: $0)) }) }
                                    .buttonStyle(.plain)
                            }
                        }.padding(.horizontal, 20)
                    }
                }
            }
            .padding(.vertical, 12)
        }
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if let full = try? await artist.with([.topSongs, .albums]) {
                top = Array(full.topSongs ?? []); albums = Array(full.albums ?? [])
            }
            loaded = true
        }
    }
}

/// A horizontal row of tiles that open the item's page (keeps the item's real type for navigation).
struct HRow<Item: MusicItem & Hashable, Label: View>: View {
    let items: [Item]
    @ViewBuilder let label: (Item) -> Label
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(alignment: .top, spacing: 14) {
                ForEach(items, id: \.id) { it in NavigationLink(value: it) { label(it) }.buttonStyle(.plain) }
            }.padding(.horizontal, 20)
        }
    }
}

/// Two-column grid of tiles.
struct Grid2<Item: MusicItem & Hashable, Label: View>: View {
    let items: [Item]
    @ViewBuilder let label: (Item, CGFloat) -> Label
    var body: some View {
        let w = (UIScreen.main.bounds.width - 54) / 2
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)], spacing: 18) {
            ForEach(items, id: \.id) { it in NavigationLink(value: it) { label(it, w) }.buttonStyle(.plain) }
        }
        .padding(.horizontal, 20)
    }
}
