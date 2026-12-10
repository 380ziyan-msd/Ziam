import SwiftUI
import MusicKit

/// Album art with a rounded, glassy frame; a soft placeholder when there is none.
struct Art: View {
    let artwork: Artwork?
    var size: CGFloat
    var radius: CGFloat = 12
    var body: some View {
        Group {
            if let artwork {
                ArtworkImage(artwork, width: size, height: size)
            } else {
                ZStack {
                    LinearGradient(colors: [Color.zAccent.opacity(0.5), .purple.opacity(0.4)], startPoint: .topLeading, endPoint: .bottomTrailing)
                    Image(systemName: "music.note").font(.system(size: size * 0.32, weight: .semibold)).foregroundStyle(.white.opacity(0.85))
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).stroke(.white.opacity(0.08), lineWidth: 0.5))
    }
}

struct Tile: View {
    let artwork: Artwork?
    let title: String
    var subtitle: String?
    var size: CGFloat = 150
    var badge: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Art(artwork: artwork, size: size, radius: 14)
                .overlay(alignment: .topLeading) {
                    if let badge {
                        Text(badge).font(.caption2.weight(.heavy)).padding(.horizontal, 7).padding(.vertical, 4)
                            .background(.ultraThinMaterial, in: Capsule()).padding(8)
                    }
                }
                .shadow(color: .black.opacity(0.35), radius: 10, y: 6)
            Text(title).font(.subheadline.weight(.semibold)).lineLimit(1)
            if let subtitle { Text(subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
        }
        .frame(width: size)
    }
}

struct SectionHeader: View {
    let title: Text
    var subtitle: Text?
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            title.font(.title2.bold())
            if let subtitle { subtitle.font(.subheadline).foregroundStyle(.secondary) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 20)
    }
}

struct SongRow: View {
    @EnvironmentObject var np: NowPlaying
    let id: MusicItemID
    let artwork: Artwork?
    let title: String
    let subtitle: String?
    var duration: TimeInterval?
    var number: Int?
    var body: some View {
        HStack(spacing: 12) {
            if let number { Text("\(number)").font(.subheadline.monospacedDigit()).foregroundStyle(.secondary).frame(width: 22) }
            else { Art(artwork: artwork, size: 48, radius: 8) }
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.body.weight(.medium)).lineLimit(1)
                    .foregroundStyle(np.currentID == id ? Color.zAccent : .primary)
                if let subtitle { Text(subtitle).font(.subheadline).foregroundStyle(.secondary).lineLimit(1) }
            }
            Spacer(minLength: 8)
            if np.currentID == id && np.isPlaying {
                Image(systemName: "waveform").symbolEffect(.variableColor.iterative).foregroundStyle(Color.zAccent)
            } else if let duration { Text(timeString(duration)).font(.caption.monospacedDigit()).foregroundStyle(.secondary) }
        }
        .contentShape(Rectangle())
        .padding(.horizontal, 20).padding(.vertical, 6)
    }
}

struct PlayButtons: View {
    var play: () -> Void
    var shuffle: () -> Void
    var body: some View {
        HStack(spacing: 12) {
            Button(action: play) { Label("Play", systemImage: "play.fill").bold().frame(maxWidth: .infinity).padding(.vertical, 13) }
                .buttonStyle(.borderedProminent)
            Button(action: shuffle) { Label("Shuffle", systemImage: "shuffle").bold().frame(maxWidth: .infinity).padding(.vertical, 13) }
                .buttonStyle(.bordered)
        }
        .clipShape(Capsule())
        .padding(.horizontal, 20)
    }
}

struct LoadingView: View {
    var body: some View { ProgressView().frame(maxWidth: .infinity).padding(40) }
}

struct EmptyNote: View {
    let icon: String
    let text: LocalizedStringKey
    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: icon).font(.system(size: 36)).foregroundStyle(.secondary)
            Text(text).font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity).padding(40)
    }
}

// MARK: - Mini player

struct MiniPlayer: View {
    @EnvironmentObject var np: NowPlaying
    @EnvironmentObject var model: AppModel
    var body: some View {
        if np.entry != nil {
            HStack(spacing: 12) {
                Art(artwork: np.artwork, size: 44, radius: 9)
                VStack(alignment: .leading, spacing: 1) {
                    Text(np.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                    Text(np.artist).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer(minLength: 4)
                Button { np.toggle() } label: { Image(systemName: np.isPlaying ? "pause.fill" : "play.fill").font(.title3).frame(width: 40, height: 40) }
                Button { np.next() } label: { Image(systemName: "forward.fill").font(.title3).frame(width: 40, height: 40) }
            }
            .foregroundStyle(.white)
            .padding(.leading, 8).padding(.trailing, 10).padding(.vertical, 8)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(.white.opacity(0.1), lineWidth: 0.5))
            .shadow(color: .black.opacity(0.4), radius: 16, y: 8)
            .padding(.horizontal, 10).padding(.bottom, 6)
            .contentShape(Rectangle())
            .onTapGesture { model.showNowPlaying = true }
            .transition(.move(edge: .bottom).combined(with: .opacity))
        }
    }
}
