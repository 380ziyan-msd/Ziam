import SwiftUI
import MediaPlayer
import AVKit
import CoreImage

struct NowPlayingView: View {
    @EnvironmentObject var np: NowPlaying
    @Environment(\.dismiss) private var dismiss
    enum Pane: Hashable { case art, lyrics, queue }
    @State private var pane: Pane = .art
    @State private var lyrics = LyricsResult()
    @State private var lyricsLoaded = false
    @State private var scrub: Double?
    @State private var showSound = false
    @StateObject private var backdrop = Backdrop()
    @StateObject private var route = OutputRoute()
    @AppStorage("onlineLyrics") private var onlineLyrics = true

    var body: some View {
        ZStack {
            BackdropView(backdrop: backdrop)
            VStack(spacing: 16) {
                HStack {
                    CircleButton(icon: "chevron.down") { dismiss() }
                    Spacer()
                    Picker("", selection: $pane) {
                        Text("Now Playing").tag(Pane.art)
                        Text("Lyrics").tag(Pane.lyrics)
                        Text("Up Next").tag(Pane.queue)
                    }
                    .pickerStyle(.segmented).frame(maxWidth: 270)
                    Spacer()
                    CircleButton(icon: "slider.horizontal.3") { showSound = true }
                }
                Group {
                    switch pane {
                    case .art: artPane
                    case .lyrics: LyricsPane(lyrics: lyrics, loaded: lyricsLoaded, enabled: onlineLyrics)
                    case .queue: QueuePane()
                    }
                }
                .frame(maxHeight: .infinity)
                .animation(.spring(response: 0.45, dampingFraction: 0.85), value: pane)

                VStack(alignment: .leading, spacing: 2) {
                    Text(np.title).font(.title2.bold()).lineLimit(1)
                    Text(np.artist).font(.title3).foregroundStyle(.white.opacity(0.65)).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                VStack(spacing: 4) {
                    Slider(value: Binding(get: { scrub ?? np.time }, set: { scrub = $0 }), in: 0...max(1, np.duration)) { editing in
                        if !editing, let s = scrub { np.seek(s); scrub = nil }
                    }
                    .tint(.white)
                    HStack {
                        Text(timeString(scrub ?? np.time))
                        Spacer()
                        Text("-" + timeString(max(0, np.duration - (scrub ?? np.time))))
                    }
                    .font(.caption.monospacedDigit()).foregroundStyle(.white.opacity(0.6))
                }

                HStack {
                    ControlButton(icon: "shuffle", size: 22, on: np.shuffleOn) { np.toggleShuffle() }
                        .symbolEffect(.bounce.up, value: np.shuffleOn)
                    Spacer()
                    ControlButton(icon: "backward.fill", size: 30) { np.previous() }
                    Spacer()
                    Button { np.toggle() } label: {
                        Image(systemName: np.isPlaying ? "pause.fill" : "play.fill").font(.system(size: 46, weight: .bold))
                            .frame(width: 84, height: 84)
                            .contentTransition(.symbolEffect(.replace))
                    }
                    Spacer()
                    ControlButton(icon: "forward.fill", size: 30) { np.next() }
                    Spacer()
                    ControlButton(icon: np.repeatMode == .one ? "repeat.1" : "repeat", size: 22, on: np.repeatMode != .none) { np.cycleRepeat() }
                        .symbolEffect(.bounce.down, value: np.repeatMode)
                }

                HStack(spacing: 10) {
                    Image(systemName: "speaker.fill").font(.caption).foregroundStyle(.white.opacity(0.6))
                    SystemVolume().frame(height: 30)
                    Image(systemName: "speaker.wave.3.fill").font(.caption).foregroundStyle(.white.opacity(0.6))
                }

                // Where the sound is going (AirPods, car, speaker...) — tap to change. Lyrics and Up Next on the right.
                HStack(spacing: 18) {
                    ZStack(alignment: .leading) {
                        Label(route.name, systemImage: route.icon)
                            .font(.subheadline.weight(.semibold)).lineLimit(1)
                            .foregroundStyle(backdrop.accent)
                            .contentTransition(.symbolEffect(.replace))
                        AirPlayButton().opacity(0.02)
                    }
                    Spacer()
                    ControlButton(icon: "quote.bubble", size: 19, on: pane == .lyrics) { pane = pane == .lyrics ? .art : .lyrics }
                    ControlButton(icon: "list.bullet", size: 19, on: pane == .queue) { pane = pane == .queue ? .art : .queue }
                }
                .frame(height: 40)
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 24).padding(.top, 8).padding(.bottom, 10)
        }
        .task(id: np.currentID) {
            await backdrop.load(np.current)
            lyricsLoaded = false; lyrics = LyricsResult()
            guard onlineLyrics, let t = np.current else { lyricsLoaded = true; return }
            lyrics = await LyricsService.fetch(title: t.title, artist: t.artist, album: t.album, duration: t.duration ?? np.duration)
            lyricsLoaded = true
        }
        .sheet(isPresented: $showSound) { SoundSheet().presentationDetents([.medium, .large]) }
    }

    private var artPane: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            Art(track: np.current, size: side, radius: 22)
                .shadow(color: .black.opacity(0.55), radius: 40, y: 24)
                .scaleEffect(np.isPlaying ? 1 : 0.86)
                .animation(.spring(response: 0.55, dampingFraction: 0.7), value: np.isPlaying)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

// MARK: - Lyrics

struct LyricsPane: View {
    @EnvironmentObject var np: NowPlaying
    let lyrics: LyricsResult
    let loaded: Bool
    let enabled: Bool

    private var current: Int {
        var idx = -1
        for l in lyrics.synced where l.time <= np.time + 0.25 { idx = l.id }
        return idx
    }

    var body: some View {
        if !enabled {
            EmptyNote(icon: "quote.bubble", text: "Lyrics are turned off in Settings.")
        } else if !loaded {
            LoadingView()
        } else if !lyrics.synced.isEmpty {
            ScrollViewReader { proxy in
                ScrollView(showsIndicators: false) {
                    VStack(alignment: .leading, spacing: 18) {
                        ForEach(lyrics.synced) { line in
                            let on = line.id == current
                            Text(line.text.isEmpty ? "♪" : line.text)
                                .font(.system(size: 28, weight: .bold))
                                .foregroundStyle(.white.opacity(on ? 1 : 0.32))
                                .blur(radius: on ? 0 : 0.6)
                                .scaleEffect(on ? 1 : 0.97, anchor: .leading)
                                .animation(.spring(response: 0.5, dampingFraction: 0.8), value: on)
                                .id(line.id)
                                .onTapGesture { np.seek(line.time) }
                        }
                    }
                    .padding(.vertical, 120)
                }
                .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.15), .init(color: .black, location: 0.8), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom))
                .onChange(of: current) { _, new in
                    guard new >= 0 else { return }
                    withAnimation(.spring(response: 0.6, dampingFraction: 0.9)) { proxy.scrollTo(new, anchor: .init(x: 0, y: 0.35)) }
                }
            }
        } else if let plain = lyrics.plain, !plain.isEmpty {
            ScrollView(showsIndicators: false) {
                Text(plain).font(.title3.weight(.semibold)).foregroundStyle(.white.opacity(0.85)).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 20)
            }
        } else {
            EmptyNote(icon: "quote.bubble", text: "No lyrics for this song.")
        }
    }
}

// MARK: - Up next

struct QueuePane: View {
    @EnvironmentObject var np: NowPlaying
    var body: some View {
        let entries = np.queue
        if entries.isEmpty {
            EmptyNote(icon: "list.bullet", text: "Nothing up next.")
        } else {
            ScrollView(showsIndicators: false) {
                LazyVStack(spacing: 4) {
                    ForEach(entries) { e in
                        Button { np.jump(to: e) } label: {
                            HStack(spacing: 12) {
                                Art(track: e, size: 46, radius: 8)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(e.title).font(.body.weight(.semibold)).lineLimit(1)
                                        .foregroundStyle(e.id == np.currentID ? Color.zAccent : .white)
                                    if !e.artist.isEmpty { Text(e.artist).font(.subheadline).foregroundStyle(.white.opacity(0.6)).lineLimit(1) }
                                }
                                Spacer()
                            }
                            .padding(8)
                            .background(e.id == np.currentID ? AnyShapeStyle(.ultraThinMaterial) : AnyShapeStyle(.clear), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

// MARK: - Sound

struct SoundSheet: View {
    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label { Text("Apple Music songs are protected: no app can change their bass or effects. The iPhone shapes their sound itself.") } icon: { Image(systemName: "lock.shield") }
                        .font(.subheadline)
                }
                Section(header: Text("On your iPhone")) {
                    Label("Equalizer (Bass Booster…): Settings › Apps › Music › EQ", systemImage: "slider.vertical.3")
                    Label("Lossless & Hi-Res: Settings › Apps › Music › Audio Quality", systemImage: "waveform")
                    Label("Dolby Atmos & Spatial Audio: Settings › Apps › Music", systemImage: "airpods")
                }
                .font(.subheadline)
                Section {
                    Button { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } } label: {
                        Label("Open Settings", systemImage: "gear")
                    }
                }
                Section(footer: Text("The Ziam app for Mac shapes full songs with its own sound engine: bass, equalizer, boost and effects.")) {
                    Link(destination: URL(string: "https://github.com/380ziyan-msd/Ziam/releases/latest")!) { Label("Ziam for Mac", systemImage: "desktopcomputer") }
                }
            }
            .navigationTitle(Text("Sound"))
            .navigationBarTitleDisplayMode(.inline)
        }
        .preferredColorScheme(.dark)
    }
}

// MARK: - Pieces

struct CircleButton: View {
    let icon: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 16, weight: .bold)).frame(width: 40, height: 40)
                .background(.ultraThinMaterial, in: Circle())
        }
    }
}

struct ControlButton: View {
    let icon: String
    var size: CGFloat
    var on = true
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: size, weight: .semibold))
                .foregroundStyle(.white.opacity(on ? 1 : 0.45)).frame(width: 52, height: 52)
        }
    }
}

struct SystemVolume: UIViewRepresentable {
    func makeUIView(context: Context) -> MPVolumeView {
        let v = MPVolumeView(frame: .zero)
        v.tintColor = .white
        return v
    }
    func updateUIView(_ uiView: MPVolumeView, context: Context) {}
}

struct AirPlayButton: UIViewRepresentable {
    func makeUIView(context: Context) -> AVRoutePickerView {
        let v = AVRoutePickerView()
        v.tintColor = .white
        v.activeTintColor = UIColor(Color.zAccent)
        return v
    }
    func updateUIView(_ uiView: AVRoutePickerView, context: Context) {}
}

/// The song's colours as a soft, slowly turning light. The art is blurred once per song in a tiny picture,
/// so the phone has nothing heavy to redraw (no live blur — cool and battery-friendly).
@MainActor
final class Backdrop: ObservableObject {
    @Published var image: UIImage?
    @Published var color: Color = .black
    private var last: URL?

    /// The album's colour made bright enough to read on black.
    var accent: Color {
        var h: CGFloat = 0, sat: CGFloat = 0, b: CGFloat = 0, al: CGFloat = 0
        guard UIColor(color).getHue(&h, saturation: &sat, brightness: &b, alpha: &al), sat > 0.08 else { return .white }
        return Color(hue: Double(h), saturation: Double(min(1, max(sat, 0.55))), brightness: 0.95)
    }
    private static let ctx = CIContext()

    private var lastID: String?

    func load(_ track: ZTrack?) async {
        guard let track, track.id != lastID else { return }
        lastID = track.id
        var small: UIImage?
        if let url = track.artURL(16) {
            if url == last { return }
            last = url
            if let (data, _) = try? await URLSession.shared.data(from: url) { small = UIImage(data: data) }
        } else {
            small = track.item?.artwork?.image(at: CGSize(width: 64, height: 64))
        }
        guard let small else { image = nil; color = .black; return }
        image = Self.soften(small)
        if let avg = Self.average(small) { color = avg }
    }

    /// The artwork's average colour, for the light behind it.
    static func average(_ img: UIImage) -> Color? {
        guard let ci = CIImage(image: img) else { return nil }
        let out = ci.applyingFilter("CIAreaAverage", parameters: [kCIInputExtentKey: CIVector(cgRect: ci.extent)])
        var px = [UInt8](repeating: 0, count: 4)
        ctx.render(out, toBitmap: &px, rowBytes: 4, bounds: CGRect(x: 0, y: 0, width: 1, height: 1), format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
        return Color(red: Double(px[0]) / 255, green: Double(px[1]) / 255, blue: Double(px[2]) / 255)
    }

    static func soften(_ img: UIImage) -> UIImage? {
        guard let ci = CIImage(image: img) else { return img }
        let blurred = ci.clampedToExtent().applyingGaussianBlur(sigma: 4).cropped(to: ci.extent)
            .applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 1.6, kCIInputBrightnessKey: -0.05])
        guard let cg = ctx.createCGImage(blurred, from: ci.extent) else { return img }
        return UIImage(cgImage: cg)
    }
}

struct BackdropView: View {
    @ObservedObject var backdrop: Backdrop
    @State private var turn = false
    var body: some View {
        GeometryReader { geo in
            let side = max(geo.size.width, geo.size.height) * 1.6
            ZStack {
                backdrop.color.opacity(0.6)
                if let img = backdrop.image {
                    Image(uiImage: img).resizable().interpolation(.high).scaledToFill()
                        .frame(width: side, height: side)
                        .rotationEffect(.degrees(turn ? 360 : 0))
                        .animation(.linear(duration: 80).repeatForever(autoreverses: false), value: turn)
                        .transition(.opacity)
                }
                LinearGradient(colors: [.black.opacity(0.2), .black.opacity(0.55)], startPoint: .top, endPoint: .bottom)
            }
            .frame(width: geo.size.width, height: geo.size.height)
            .clipped()
        }
        .ignoresSafeArea()
        .animation(.easeInOut(duration: 0.8), value: backdrop.image)
        .onAppear { turn = true }
    }
}

/// The device the sound is playing on right now, with a matching icon.
@MainActor
final class OutputRoute: ObservableObject {
    @Published var name = "iPhone"
    @Published var icon = "iphone"
    private var token: NSObjectProtocol?

    init() {
        update()
        token = NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.update() }
        }
    }
    deinit { if let token { NotificationCenter.default.removeObserver(token) } }

    func update() {
        guard let out = AVAudioSession.sharedInstance().currentRoute.outputs.first else { name = "iPhone"; icon = "iphone"; return }
        let n = out.portName, l = n.lowercased()
        switch out.portType {
        case .builtInSpeaker, .builtInReceiver: name = "iPhone"; icon = "iphone"
        case .carAudio: name = n; icon = "car.fill"
        case .HDMI: name = n; icon = "tv"
        case .headphones: name = n; icon = "headphones"
        case .airPlay:
            name = n; icon = l.contains("homepod") ? "homepod.fill" : l.contains("tv") ? "appletv.fill" : "hifispeaker.fill"
        case .bluetoothA2DP, .bluetoothLE, .bluetoothHFP:
            name = n
            if l.contains("airpods max") { icon = "airpodsmax" }
            else if l.contains("airpods pro") { icon = "airpodspro" }
            else if l.contains("airpods") { icon = "airpods" }
            else if l.contains("beats") { icon = "beats.headphones" }
            else if l.contains("car") || l.contains("auto") || l.contains("voiture") { icon = "car.fill" }
            else { icon = "hifispeaker.fill" }
        default: name = n; icon = "speaker.wave.2.fill"
        }
    }
}
