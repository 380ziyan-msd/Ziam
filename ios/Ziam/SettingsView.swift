import SwiftUI
import MusicKit

struct SettingsView: View {
    @EnvironmentObject var model: AppModel
    @AppStorage("onlineLyrics") private var onlineLyrics = true
    @State private var showSound = false

    private var version: String { Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0" }
    private func openSettings() { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }

    var body: some View {
        List {
            Section {
                Button(action: openSettings) {
                    row(icon: "globe", color: .blue, title: Text("Language"), detail: Text(Locale.current.localizedString(forLanguageCode: Locale.current.language.languageCode?.identifier ?? "en")?.capitalized ?? ""))
                }
            } footer: { Text("Choose English or Français in iPhone Settings › Apps › Ziam › Language.") }

            Section(header: Text("Apple Music")) {
                row(icon: "music.note", color: .pink, title: Text("Subscription"),
                    detail: model.canPlay ? Text("Active") : Text("Not active"))
                if !model.canPlay && model.canSubscribe {
                    Button { model.showOffer = true } label: { row(icon: "sparkles", color: .orange, title: Text("Try Apple Music"), detail: nil) }
                }
            }

            Section(header: Text("Sound")) {
                Button { showSound = true } label: { row(icon: "slider.horizontal.3", color: .red, title: Text("Equalizer & quality"), detail: nil) }
            }

            Section(header: Text("Playback & Lyrics")) {
                Toggle(isOn: $onlineLyrics) { row(icon: "quote.bubble.fill", color: .purple, title: Text("Find Lyrics Online"), detail: nil) }
            }

            Section(header: Text("Ziam Apps")) {
                Link(destination: URL(string: "https://github.com/380ziyan-msd/Ziam/releases/latest")!) {
                    row(icon: "desktopcomputer", color: .gray, title: Text("Ziam for Mac & Windows"), detail: nil)
                }
                Link(destination: URL(string: "https://380ziyan-msd.github.io/Ziam/")!) {
                    row(icon: "safari", color: .teal, title: Text("Ziam on the web"), detail: nil)
                }
            }

            Section(header: Text("About")) {
                row(icon: "info.circle.fill", color: .indigo, title: Text("Version"), detail: Text(verbatim: version))
                Link(destination: URL(string: "https://380ziyan-msd.github.io/Ziam/privacy.html")!) {
                    row(icon: "hand.raised.fill", color: .blue, title: Text("Privacy"), detail: nil)
                }
            }
        }
        .scrollContentBackground(.hidden)
        .navigationTitle(Text("Settings"))
        .sheet(isPresented: $showSound) { SoundSheet().presentationDetents([.medium, .large]) }
    }

    private func row(icon: String, color: Color, title: Text, detail: Text?) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white)
                .frame(width: 30, height: 30).background(color.gradient, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            title.foregroundStyle(.primary)
            Spacer()
            if let detail { detail.foregroundStyle(.secondary) }
        }
    }
}
