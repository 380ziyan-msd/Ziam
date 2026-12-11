import SwiftUI
import MediaPlayer

// MARK: - Home

struct HomeView: View {
    @EnvironmentObject var model: AppModel
    @State private var viral: [ZTrack] = []
    @State private var albums: [ZAlbum] = []
    @State private var recent: [ZTrack] = []
    @State private var playlists: [LibCollection] = []
    @State private var top: [ZTrack] = []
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
                        HStack(alignment: .lastTextBaseline) {
                            SectionHeader(title: Text("Viral on TikTok"), subtitle: Text("The songs blowing up right now"))
                            Button { model.play(viral) } label: { Text("Play All").font(.subheadline.weight(.semibold)) }
                                .padding(.trailing, 20)
                        }
                        ScrollView(.horizontal, showsIndicators: false) {
                            LazyHStack(alignment: .top, spacing: 14) {
                                ForEach(Array(viral.enumerated()), id: \.element.id) { i, t in
                                    Button { model.play(viral, startingAt: t) } label: {
                                        Tile(url: t.artURL(150), title: t.title, subtitle: t.artist, badge: i < 3 ? "🔥 \(i + 1)" : nil)
                                    }.buttonStyle(.plain)
                                }
                            }
                            .padding(.horizontal, 20)
                        }
                    }
                }

                if !recent.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: Text("Recently Added"))
                        ScrollView(.horizontal, showsIndicators: false) {
                            LazyHStack(alignment: .top, spacing: 14) {
                                ForEach(recent) { t in
                                    Button { model.play(recent, startingAt: t) } label: {
                                        Tile(url: nil, item: t.item, title: t.title, subtitle: t.artist)
                                    }.buttonStyle(.plain)
                                }
                            }
                            .padding(.horizontal, 20)
                        }
                    }
                }

                if !playlists.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: Text("Your Playlists"))
                        HRow(items: playlists) { p in Tile(url: nil, item: p.cover, title: p.title, subtitle: p.subtitle) }
                    }
                }

                if !albums.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: Text("Top Albums"), subtitle: Text("Most played on Apple Music"))
                        HRow(items: albums) { a in Tile(url: artURL(from: a.art, 150), title: a.title, subtitle: a.artist) }
                    }
                }

                if !top.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        SectionHeader(title: Text("Top Songs"), subtitle: Text("Most played on Apple Music"))
                        LazyVStack(spacing: 0) {
                            ForEach(top.prefix(30)) { t in
                                Button { model.play(top, startingAt: t) } label: { SongRow(track: t) }.buttonStyle(.plain)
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
        await Store.loadCountry()
        let lib = Store.library()
        recent = Store.recentlyAdded()
        playlists = Array(lib.playlists.prefix(12))
        async let t = Store.topSongs()
        async let a = Store.topAlbums()
        let (tt, aa) = await (t, a)
        top = tt; albums = aa; loaded = true
        viral = await Store.viral()
    }
}

// MARK: - Search

struct SearchView: View {
    @EnvironmentObject var model: AppModel
    @State private var query = ""
    @State private var songs: [ZTrack] = []
    @State private var albums: [ZAlbum] = []
    @State private var artists: [ZArtist] = []
    @State private var searching = false
    private let ideas = ["Aya Nakamura", "Werenoi", "Tiakola", "Drake", "Ninho", "Burna Boy", "SZA", "Gims"]

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 26) {
                if query.trimmingCharacters(in: .whitespaces).isEmpty {
                    SectionHeader(title: Text("Try"))
                    FlowChips(items: ideas) { query = $0 }.padding(.horizontal, 20)
                } else if searching && songs.isEmpty {
                    LoadingView()
                } else if !searching && songs.isEmpty {
                    EmptyNote(icon: "magnifyingglass", text: "No results")
                } else {
                    if !artists.isEmpty {
                        HRow(items: artists) { a in Tile(url: artURL(from: a.art, 92), title: a.name, size: 92, round: true) }
                    }
                    if !songs.isEmpty {
                        SectionHeader(title: Text("Songs"))
                        LazyVStack(spacing: 0) {
                            ForEach(songs) { t in
                                Button { model.play(songs, startingAt: t) } label: { SongRow(track: t) }.buttonStyle(.plain)
                            }
                        }
                    }
                    if !albums.isEmpty {
                        SectionHeader(title: Text("Albums"))
                        HRow(items: albums) { a in Tile(url: artURL(from: a.art, 150), title: a.title, subtitle: a.artist) }
                    }
                }
            }
            .padding(.vertical, 12)
        }
        .navigationTitle(Text("Search"))
        .searchable(text: $query, prompt: Text("Songs, artists, albums"))
        .task(id: query) {
            try? await Task.sleep(for: .milliseconds(450))
            guard !Task.isCancelled else { return }
            await search()
        }
    }

    private func search() async {
        let term = query.trimmingCharacters(in: .whitespaces)
        guard !term.isEmpty else { songs = []; albums = []; artists = []; return }
        searching = true
        defer { searching = false }
        let res = await Store.search(term)
        guard term == query.trimmingCharacters(in: .whitespaces) else { return }
        songs = res.songs; albums = res.albums; artists = res.artists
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

// MARK: - Library (the iPhone's music library)

struct LibraryView: View {
    enum Kind: String, CaseIterable { case playlists, albums, songs }
    @EnvironmentObject var model: AppModel
    @State private var kind: Kind = .playlists
    @State private var playlists: [LibCollection] = []
    @State private var albums: [LibCollection] = []
    @State private var songs: [ZTrack] = []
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
                    Grid2(items: playlists) { p, w in Tile(url: nil, item: p.cover, title: p.title, subtitle: p.subtitle, size: w) }
                case .albums:
                    if loaded && albums.isEmpty { EmptyNote(icon: "square.stack", text: "Albums you add in Apple Music appear here.") }
                    Grid2(items: albums) { a, w in Tile(url: nil, item: a.cover, title: a.title, subtitle: a.subtitle, size: w) }
                case .songs:
                    if loaded && songs.isEmpty { EmptyNote(icon: "music.note", text: "Songs you add in Apple Music appear here.") }
                    if !songs.isEmpty {
                        PlayButtons(play: { model.play(songs) }, shuffle: { model.play(songs, shuffle: true) })
                    }
                    LazyVStack(spacing: 0) {
                        ForEach(songs) { t in
                            Button { model.play(songs, startingAt: t) } label: { SongRow(track: t) }.buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(.vertical, 12)
        }
        .navigationTitle(Text("Library"))
        .refreshable { load() }
        .task { if !loaded { load() } }
    }

    private func load() {
        let lib = Store.library()
        playlists = lib.playlists; albums = lib.albums; songs = lib.songs
        loaded = true
    }
}

// MARK: - Album, playlist, artist

struct CollectionHeader: View {
    var url: URL?
    var item: MPMediaItem?
    let title: String
    let subtitle: String?
    var body: some View {
        VStack(spacing: 10) {
            Art(url: url, item: item, size: 250, radius: 20).shadow(color: .black.opacity(0.5), radius: 30, y: 18)
            Text(title).font(.title2.bold()).multilineTextAlignment(.center)
            if let subtitle { Text(subtitle).font(.headline).foregroundStyle(Color.zAccent).multilineTextAlignment(.center) }
        }
        .padding(.horizontal, 24).padding(.top, 8)
    }
}

/// An album from the Apple Music catalogue.
struct AlbumView: View {
    @EnvironmentObject var model: AppModel
    let album: ZAlbum
    @State private var tracks: [ZTrack] = []
    @State private var loaded = false
    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                CollectionHeader(url: artURL(from: album.art, 250), title: album.title, subtitle: album.artist)
                PlayButtons(play: { model.play(tracks) }, shuffle: { model.play(tracks, shuffle: true) })
                if !loaded { LoadingView() }
                LazyVStack(spacing: 0) {
                    ForEach(Array(tracks.enumerated()), id: \.element.id) { i, t in
                        Button { model.play(tracks, startingAt: t) } label: { SongRow(track: t, number: i + 1) }.buttonStyle(.plain)
                    }
                }
                if let y = album.year { Text(verbatim: y).font(.footnote).foregroundStyle(.secondary) }
            }
            .padding(.bottom, 20)
        }
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if !loaded { tracks = await Store.albumTracks(album.id); loaded = true }
        }
    }
}

/// A playlist or album from the iPhone's library.
struct CollectionView: View {
    @EnvironmentObject var model: AppModel
    let collection: LibCollection
    var body: some View {
        let tracks = collection.tracks
        ScrollView {
            VStack(spacing: 18) {
                CollectionHeader(item: collection.cover, title: collection.title, subtitle: collection.subtitle)
                PlayButtons(play: { model.play(tracks) }, shuffle: { model.play(tracks, shuffle: true) })
                LazyVStack(spacing: 0) {
                    ForEach(tracks) { t in
                        Button { model.play(tracks, startingAt: t) } label: { SongRow(track: t) }.buttonStyle(.plain)
                    }
                }
            }
            .padding(.bottom, 20)
        }
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct ArtistView: View {
    @EnvironmentObject var model: AppModel
    let artist: ZArtist
    @State private var top: [ZTrack] = []
    @State private var albums: [ZAlbum] = []
    @State private var loaded = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(spacing: 10) {
                    Art(url: artURL(from: albums.first?.art ?? artist.art, 190), size: 190, radius: 95)
                        .shadow(color: .black.opacity(0.5), radius: 26, y: 14)
                    Text(artist.name).font(.largeTitle.bold()).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                PlayButtons(play: { model.play(top) }, shuffle: { model.play(top, shuffle: true) })
                if !loaded { LoadingView() }
                if !top.isEmpty {
                    SectionHeader(title: Text("Top Songs"))
                    LazyVStack(spacing: 0) {
                        ForEach(top.prefix(10)) { t in
                            Button { model.play(top, startingAt: t) } label: { SongRow(track: t, subtitle: t.album) }.buttonStyle(.plain)
                        }
                    }
                }
                if !albums.isEmpty {
                    SectionHeader(title: Text("Albums"))
                    HRow(items: albums) { a in Tile(url: artURL(from: a.art, 150), title: a.title, subtitle: a.year) }
                }
            }
            .padding(.vertical, 12)
        }
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if !loaded { let r = await Store.artist(artist.id); top = r.top; albums = r.albums; loaded = true }
        }
    }
}

/// A horizontal row of tiles that open the item's page.
struct HRow<Item: Identifiable & Hashable, Label: View>: View {
    let items: [Item]
    @ViewBuilder let label: (Item) -> Label
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(alignment: .top, spacing: 14) {
                ForEach(items) { it in NavigationLink(value: it) { label(it) }.buttonStyle(.plain) }
            }.padding(.horizontal, 20)
        }
    }
}

/// Two-column grid of tiles.
struct Grid2<Item: Identifiable & Hashable, Label: View>: View {
    let items: [Item]
    @ViewBuilder let label: (Item, CGFloat) -> Label
    var body: some View {
        let w = (UIScreen.main.bounds.width - 54) / 2
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)], spacing: 18) {
            ForEach(items) { it in NavigationLink(value: it) { label(it, w) }.buttonStyle(.plain) }
        }
        .padding(.horizontal, 20)
    }
}
