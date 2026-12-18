import SwiftUI
import MediaPlayer

@main
struct ZiamApp: App {
    @StateObject private var model = AppModel()
    var body: some Scene {
        WindowGroup {
            // Your Ziam design, with the iPhone playing the music (see WebShell.swift)
            WebRoot()
                .ignoresSafeArea()
                .background(Color.black)
                .preferredColorScheme(.dark)
                .statusBarHidden(false)
        }
    }
}

struct RootView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.scenePhase) private var phase
    var body: some View {
        Group {
            if model.authorized { MainTabs() } else { WelcomeView() }
        }
        .animation(.easeInOut(duration: 0.4), value: model.authorized)
        .alert(item: Binding(get: { model.message.map { AlertText(text: $0) } }, set: { _ in model.message = nil })) { a in
            Alert(title: Text("Ziam"), message: Text(a.text))
        }
        .onChange(of: phase) { _, p in if p == .active && model.authorized { Task { await model.refresh() } } }
    }
}

struct AlertText: Identifiable { let text: String; var id: String { text } }

// MARK: - Welcome

struct WelcomeView: View {
    @EnvironmentObject var model: AppModel
    @State private var glow = false
    var body: some View {
        ZStack {
            Color.zBack.ignoresSafeArea()
            Circle().fill(Color.zAccent.opacity(0.35)).frame(width: 420).blur(radius: 120)
                .offset(x: glow ? 80 : -80, y: glow ? -160 : -60)
                .animation(.easeInOut(duration: 9).repeatForever(autoreverses: true), value: glow)
            VStack(spacing: 22) {
                Spacer()
                Image("Logo").resizable().scaledToFit().frame(width: 132, height: 132)
                    .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
                    .shadow(color: .black.opacity(0.6), radius: 30, y: 16)
                Text("Ziam").font(.system(size: 52, weight: .bold, design: .rounded))
                Text("Your music. Your sound. Your way.").font(.title3).foregroundStyle(.secondary).multilineTextAlignment(.center)
                Spacer()
                if model.auth == .denied || model.auth == .restricted {
                    Text("Ziam needs access to Apple Music. Allow it in Settings › Ziam › Media & Apple Music.")
                        .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    Button { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } } label: {
                        Text("Open Settings").bold().frame(maxWidth: .infinity).padding(.vertical, 16)
                    }
                    .buttonStyle(.borderedProminent).clipShape(Capsule())
                } else {
                    Button { Task { await model.requestAccess() } } label: {
                        Label("Connect Apple Music", systemImage: "music.note").bold().frame(maxWidth: .infinity).padding(.vertical, 16)
                    }
                    .buttonStyle(.borderedProminent).clipShape(Capsule())
                    Text("Full songs, in the background and on the Lock Screen, from your Apple Music subscription.")
                        .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
            }
            .padding(28)
        }
        .onAppear { glow = true }
    }
}

// MARK: - Tabs

struct MainTabs: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        TabView {
            Screen { HomeView() }.tabItem { Label("Home", systemImage: "house.fill") }
            Screen { SearchView() }.tabItem { Label("Search", systemImage: "magnifyingglass") }
            Screen { LibraryView() }.tabItem { Label("Library", systemImage: "square.stack.fill") }
            Screen { SettingsView() }.tabItem { Label("Settings", systemImage: "gearshape.fill") }
        }
        .fullScreenCover(isPresented: $model.showNowPlaying) { NowPlayingView() }
    }
}

/// Every tab: a navigation stack, the shared destinations and the mini player above the tab bar.
struct Screen<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        NavigationStack {
            content
                .navigationDestination(for: ZAlbum.self) { AlbumView(album: $0) }
                .navigationDestination(for: LibCollection.self) { CollectionView(collection: $0) }
                .navigationDestination(for: ZArtist.self) { ArtistView(artist: $0) }
                .background(Color.zBack.ignoresSafeArea())
        }
        .safeAreaInset(edge: .bottom) { MiniPlayer() }
    }
}
