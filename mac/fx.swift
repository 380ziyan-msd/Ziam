// Ziam Sound Engine — plumbing. Full songs play inside WebKit, whose sound a web page can't touch.
// Ziam for Mac taps the sound of its own web view (macOS 14.2+ audio taps — only Ziam's sound, never
// other apps), mutes the original, runs it through FXDSP and plays the result on the current output.
// If anything fails the tap is removed and the original sound comes straight back.
import Foundation
import CoreAudio
import AudioToolbox
import AppKit

final class NativeFX {
    static let shared = NativeFX()
    /// JSON status for the web app: {"state": on|ready|waiting|denied|unsupported|error, "out": speakers|headphones|external, "device": name}
    var onStatus: ((String) -> Void)?

    let dsp = FXDSP()
    private var settings: [String: Any] = [:]
    private var playing = false
    private var tapID = AudioObjectID(kAudioObjectUnknown)
    private var aggID = AudioObjectID(kAudioObjectUnknown)
    private var procID: AudioDeviceIOProcID?
    private var running = false
    private var tapped: [pid_t] = []
    private var nSubIn = 0
    private var state = "ready"
    private var outKind = "speakers", outName = ""
    private var permission = -1          // 0 granted, 1 denied, other unknown
    private var asking = false
    private var listening = false
    private var idleTimer: Timer?
    private var silentSince: Date?
    private var startedAt = Date()
    private var gaveUp = false
    private var lastTrack = ""
    // audio-thread buffers
    private let cap = 16384
    private lazy var bufL = UnsafeMutablePointer<Double>.allocate(capacity: cap)
    private lazy var bufR = UnsafeMutablePointer<Double>.allocate(capacity: cap)
    private var heardSound = false

    var supported: Bool { if #available(macOS 14.2, *) { return true } else { return false } }

    // MARK: web app → engine
    func update(_ s: [String: Any]) {
        settings = s
        let track = s["track"] as? String ?? ""
        if track != lastTrack { lastTrack = track; gaveUp = false }
        playing = (s["playing"] as? NSNumber)?.boolValue ?? false
        readOutput()
        dsp.configure(s, output: outKind)
        listen()
        if !supported { report("unsupported"); return }
        if dsp.active && playing && !gaveUp { ensure() }
        if running && !playing { scheduleIdleStop() } else { idleTimer?.invalidate(); idleTimer = nil }
        if running && playing, let id = procID, aggID != kAudioObjectUnknown, !isRunningDevice() { AudioDeviceStart(aggID, id) }
        report(running ? "on" : state == "denied" ? "denied" : dsp.active ? "waiting" : "ready")
    }

    func openPrivacySettings() {
        let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_AudioCapture")!
        NSWorkspace.shared.open(u)
    }

    private let debug = ProcessInfo.processInfo.environment["ZIAM_FX_DEBUG"] != nil
    private func report(_ st: String) {
        if st != "waiting" || state != "denied" { state = st }
        if debug { FileHandle.standardError.write("[ziamfx] state=\(state) out=\(outKind) device=\(outName) active=\(dsp.active) playing=\(playing) pids=\(ourAudioPIDs())\n".data(using: .utf8)!) }
        let o: [String: Any] = ["state": state, "out": outKind, "device": outName, "active": dsp.active]
        if let d = try? JSONSerialization.data(withJSONObject: o), let j = String(data: d, encoding: .utf8) { onStatus?(j) }
    }

    // MARK: permission (System Audio Recording — Ziam only ever records its own sound)
    private typealias Preflight = @convention(c) (CFString, CFDictionary?) -> Int32
    private typealias Request = @convention(c) (CFString, CFDictionary?, @convention(block) @escaping (Bool) -> Void) -> Void
    private lazy var tcc: UnsafeMutableRawPointer? = dlopen("/System/Library/PrivateFrameworks/TCC.framework/Versions/A/TCC", RTLD_NOW)

    private func checkPermission(_ then: @escaping (Bool) -> Void) {
        if permission == 0 { then(true); return }
        guard let h = tcc, let pf = dlsym(h, "TCCAccessPreflight"), let rq = dlsym(h, "TCCAccessRequest") else { then(true); return }
        let preflight = unsafeBitCast(pf, to: Preflight.self)
        let r = preflight("kTCCServiceAudioCapture" as CFString, nil)
        if r == 0 { permission = 0; then(true); return }
        if r == 1 { permission = 1; then(false); return }
        if asking { return }
        asking = true
        let request = unsafeBitCast(rq, to: Request.self)
        request("kTCCServiceAudioCapture" as CFString, nil) { [weak self] ok in
            DispatchQueue.main.async { self?.asking = false; self?.permission = ok ? 0 : 1; then(ok) }
        }
    }

    // MARK: lifecycle
    private func ensure() {
        if running {
            if ourAudioPIDs() != tapped { restart() }
            return
        }
        checkPermission { [weak self] ok in
            guard let self else { return }
            if !ok { self.report("denied"); return }
            if self.dsp.active && !self.running { self.start() }
            self.report(self.running ? "on" : "waiting")
        }
    }

    private func restart() { stop(); if dsp.active && playing && !gaveUp { start() }; report(running ? "on" : "waiting") }

    private func start() {
        guard #available(macOS 14.2, *) else { return }
        let pids = ourAudioPIDs()
        let objs = pids.compactMap { processObject(for: $0) }
        guard !objs.isEmpty else { return }             // the web view hasn't made a sound yet
        guard let outID = defaultOutput(), let outUID = uid(of: outID) else { return }

        let desc = CATapDescription(stereoMixdownOfProcesses: objs)
        desc.uuid = UUID()
        desc.name = "Ziam Sound"
        desc.isPrivate = true
        desc.muteBehavior = .mutedWhenTapped             // original comes back by itself if we stop reading
        var tap = AudioObjectID(kAudioObjectUnknown)
        guard AudioHardwareCreateProcessTap(desc, &tap) == noErr, tap != kAudioObjectUnknown else { report("error"); return }
        // the engine reads 32-bit float audio; anything else: step aside, original sound plays
        var fmt = AudioStreamBasicDescription()
        if get(tap, kAudioTapPropertyFormat, &fmt), fmt.mFormatID != kAudioFormatLinearPCM || fmt.mFormatFlags & kAudioFormatFlagIsFloat == 0 || fmt.mBitsPerChannel != 32 {
            AudioHardwareDestroyProcessTap(tap); gaveUp = true; report("error"); return
        }

        let aggDesc: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Ziam Sound",
            kAudioAggregateDeviceUIDKey: "io.github.ziam-player.sound." + UUID().uuidString,
            kAudioAggregateDeviceMainSubDeviceKey: outUID,
            kAudioAggregateDeviceIsPrivateKey: true,
            kAudioAggregateDeviceIsStackedKey: false,
            kAudioAggregateDeviceTapAutoStartKey: true,
            kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: outUID]],
            kAudioAggregateDeviceTapListKey: [[kAudioSubTapDriftCompensationKey: true, kAudioSubTapUIDKey: desc.uuid.uuidString]],
        ]
        var agg = AudioObjectID(kAudioObjectUnknown)
        guard AudioHardwareCreateAggregateDevice(aggDesc as CFDictionary, &agg) == noErr else {
            AudioHardwareDestroyProcessTap(tap); report("error"); return
        }
        tapID = tap; aggID = agg; tapped = pids
        nSubIn = streamCount(outID, input: true)
        dsp.prepare(sampleRate: sampleRate(agg))

        var pid: AudioDeviceIOProcID?
        let st = AudioDeviceCreateIOProcIDWithBlock(&pid, agg, nil) { [unowned self] _, inData, _, outData, _ in
            self.render(inData, outData)
        }
        guard st == noErr, let pid else { teardown(); report("error"); return }
        procID = pid
        // the output device's own microphone (AirPods…) must stay off: only the tap is read
        if nSubIn > 0 { disableSubInputs(agg, pid) }
        heardSound = false; startedAt = Date(); silentSince = nil
        guard AudioDeviceStart(agg, pid) == noErr else { teardown(); report("error"); return }
        running = true
        // safety net: if nothing at all comes through the tap, give the original sound back
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in
            guard let self, self.running, !self.heardSound, self.playing else { return }
            self.gaveUp = true; self.stop(); self.report("error")
        }
    }

    private func stop() { teardown() }

    private func teardown() {
        if aggID != kAudioObjectUnknown {
            if let p = procID { AudioDeviceStop(aggID, p); AudioDeviceDestroyIOProcID(aggID, p) }
            AudioHardwareDestroyAggregateDevice(aggID)
        }
        if tapID != kAudioObjectUnknown, #available(macOS 14.2, *) { AudioHardwareDestroyProcessTap(tapID) }
        procID = nil; aggID = AudioObjectID(kAudioObjectUnknown); tapID = AudioObjectID(kAudioObjectUnknown)
        running = false; tapped = []
    }

    /// Paused for a while: release the audio device (AirPods can sleep), the tap stays ready.
    private func scheduleIdleStop() {
        if idleTimer != nil { return }
        idleTimer = Timer.scheduledTimer(withTimeInterval: 20, repeats: false) { [weak self] _ in
            guard let self, self.running, !self.playing, let p = self.procID else { return }
            AudioDeviceStop(self.aggID, p)
            self.idleTimer = nil
        }
    }

    private func isRunningDevice() -> Bool {
        var v: UInt32 = 0
        return get(aggID, kAudioDevicePropertyDeviceIsRunning, &v) && v != 0
    }

    // MARK: audio thread
    private func render(_ inData: UnsafePointer<AudioBufferList>, _ outData: UnsafeMutablePointer<AudioBufferList>) {
        let ins = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: inData))
        let outs = UnsafeMutableAudioBufferListPointer(outData)
        // frames from the first output buffer
        guard let o0 = outs.first, o0.mNumberChannels > 0 else { return }
        let n = min(cap, Int(o0.mDataByteSize) / (4 * Int(o0.mNumberChannels)))
        // gather the tap's first two channels (skip the output device's own input streams)
        var got = 0
        var loud = false
        for (bi, b) in ins.enumerated() where bi >= nSubIn {
            guard let d = b.mData?.assumingMemoryBound(to: Float.self), b.mNumberChannels > 0 else { continue }
            let ch = Int(b.mNumberChannels)
            let frames = min(n, Int(b.mDataByteSize) / (4 * ch))
            for c in 0..<ch where got < 2 {
                let dst = got == 0 ? bufL : bufR
                for i in 0..<frames { let v = Double(d[i * ch + c]); dst[i] = v; if v != 0 { loud = true } }
                if frames < n { for i in frames..<n { dst[i] = 0 } }
                got += 1
            }
            if got >= 2 { break }
        }
        if got == 0 { for i in 0..<n { bufL[i] = 0; bufR[i] = 0 } }
        if got == 1 { for i in 0..<n { bufR[i] = bufL[i] } }
        if loud { heardSound = true }
        dsp.process(bufL, bufR, n)
        // write to every output channel: L, R, then silence
        var oc = 0
        for b in outs {
            guard let d = b.mData?.assumingMemoryBound(to: Float.self), b.mNumberChannels > 0 else { continue }
            let ch = Int(b.mNumberChannels)
            let frames = min(n, Int(b.mDataByteSize) / (4 * ch))
            for c in 0..<ch {
                let g = oc + c
                if g == 0 || g == 1 {
                    let src = g == 0 ? bufL : bufR
                    if ch == 1 && outs.count == 1 { for i in 0..<frames { d[i] = Float((bufL[i] + bufR[i]) * 0.5) } }
                    else { for i in 0..<frames { d[i * ch + c] = Float(src[i]) } }
                } else { for i in 0..<frames { d[i * ch + c] = 0 } }
            }
            oc += ch
        }
    }

    // MARK: Core Audio helpers
    private typealias RespFn = @convention(c) (pid_t) -> pid_t
    private lazy var responsible: RespFn? = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "responsibility_get_pid_responsible_for_pid").map { unsafeBitCast($0, to: RespFn.self) }

    /// The WebKit helper processes that make Ziam's sound (never Ziam itself: that is where the shaped sound comes from).
    private func ourAudioPIDs() -> [pid_t] {
        let me = getpid()
        return processObjects().compactMap { obj -> pid_t? in
            var pid: pid_t = 0
            guard get(obj, kAudioProcessPropertyPID, &pid), pid != me else { return nil }
            return responsible?(pid) == me ? pid : nil
        }.sorted()
    }

    private func processObjects() -> [AudioObjectID] {
        var a = addr(kAudioHardwarePropertyProcessObjectList)
        var size: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &size) == noErr, size > 0 else { return [] }
        var ids = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
        guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &size, &ids) == noErr else { return [] }
        return ids
    }

    private func processObject(for pid: pid_t) -> AudioObjectID? {
        var a = addr(kAudioHardwarePropertyTranslatePIDToProcessObject)
        var p = pid, obj = AudioObjectID(kAudioObjectUnknown), size = UInt32(MemoryLayout<AudioObjectID>.size)
        let st = AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, UInt32(MemoryLayout<pid_t>.size), &p, &size, &obj)
        return st == noErr && obj != kAudioObjectUnknown ? obj : nil
    }

    private func defaultOutput() -> AudioObjectID? {
        var id = AudioObjectID(kAudioObjectUnknown)
        return get(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, &id) && id != kAudioObjectUnknown ? id : nil
    }

    private func uid(of dev: AudioObjectID) -> String? { cfString(dev, kAudioDevicePropertyDeviceUID) }

    private func cfString(_ obj: AudioObjectID, _ sel: AudioObjectPropertySelector) -> String? {
        var a = addr(sel)
        var v: Unmanaged<CFString>?
        var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        guard AudioObjectGetPropertyData(obj, &a, 0, nil, &size, &v) == noErr, let s = v?.takeRetainedValue() else { return nil }
        return s as String
    }

    private func sampleRate(_ dev: AudioObjectID) -> Double {
        var r: Float64 = 0
        return get(dev, kAudioDevicePropertyNominalSampleRate, &r) && r > 0 ? r : 48000
    }

    private func streamCount(_ dev: AudioObjectID, input: Bool) -> Int {
        var a = addr(kAudioDevicePropertyStreams, input ? kAudioObjectPropertyScopeInput : kAudioObjectPropertyScopeOutput)
        var size: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(dev, &a, 0, nil, &size) == noErr else { return 0 }
        return Int(size) / MemoryLayout<AudioStreamID>.size
    }

    private func disableSubInputs(_ agg: AudioObjectID, _ proc: AudioDeviceIOProcID) {
        var a = addr(kAudioDevicePropertyIOProcStreamUsage, kAudioObjectPropertyScopeInput)
        var size: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(agg, &a, 0, nil, &size) == noErr, size > 0 else { return }
        let raw = UnsafeMutableRawPointer.allocate(byteCount: Int(size), alignment: 8)
        defer { raw.deallocate() }
        raw.storeBytes(of: unsafeBitCast(proc, to: UnsafeMutableRawPointer.self), as: UnsafeMutableRawPointer.self)
        guard AudioObjectGetPropertyData(agg, &a, 0, nil, &size, raw) == noErr else { return }
        let usage = raw.assumingMemoryBound(to: AudioHardwareIOProcStreamUsage.self)
        let count = Int(usage.pointee.mNumberStreams)
        let flags = raw.advanced(by: MemoryLayout<AudioHardwareIOProcStreamUsage>.offset(of: \.mStreamIsOn)!).assumingMemoryBound(to: UInt32.self)
        for i in 0..<count { flags[i] = i < nSubIn ? 0 : 1 }
        AudioObjectSetPropertyData(agg, &a, 0, nil, size, raw)
    }

    /// What is playing the sound: laptop speakers, headphones or an external speaker.
    private func readOutput() {
        guard let dev = defaultOutput() else { return }
        outName = cfString(dev, kAudioObjectPropertyName) ?? ""
        var transport: UInt32 = 0
        _ = get(dev, kAudioDevicePropertyTransportType, &transport)
        let n = outName.lowercased()
        let headWords = ["airpods", "buds", "headphone", "headset", "casque", "écouteur", "ecouteur", "beats", "wh-", "wf-", "bose", "jabra", "earbud", "pods"]
        if transport == kAudioDeviceTransportTypeBuiltIn {
            var src: UInt32 = 0
            var a = addr(kAudioDevicePropertyDataSource, kAudioObjectPropertyScopeOutput)
            var size = UInt32(4)
            let ok = AudioObjectGetPropertyData(dev, &a, 0, nil, &size, &src) == noErr
            outKind = ok && src == 0x6864706E /* 'hdpn' */ ? "headphones" : "speakers"
        } else if headWords.contains(where: { n.contains($0) }) {
            outKind = "headphones"
        } else {
            outKind = "external"
        }
    }

    private func listen() {
        if listening { return }
        listening = true
        let sys = AudioObjectID(kAudioObjectSystemObject)
        var a1 = addr(kAudioHardwarePropertyDefaultOutputDevice)
        AudioObjectAddPropertyListenerBlock(sys, &a1, DispatchQueue.main) { [weak self] _, _ in
            guard let self else { return }
            self.readOutput(); self.dsp.configure(self.settings, output: self.outKind)
            if self.running { self.restart() } else { self.report(self.state) }
        }
        var a2 = addr(kAudioHardwarePropertyProcessObjectList)
        AudioObjectAddPropertyListenerBlock(sys, &a2, DispatchQueue.main) { [weak self] _, _ in
            guard let self, self.dsp.active, self.playing, !self.gaveUp, self.permission == 0 else { return }
            if !self.running || self.ourAudioPIDs() != self.tapped { self.restart() }
        }
    }

    private func addr(_ sel: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: sel, mScope: scope, mElement: kAudioObjectPropertyElementMain)
    }

    @discardableResult
    private func get<T>(_ obj: AudioObjectID, _ sel: AudioObjectPropertySelector, _ value: inout T) -> Bool {
        var a = addr(sel)
        var size = UInt32(MemoryLayout<T>.size)
        return AudioObjectGetPropertyData(obj, &a, 0, nil, &size, &value) == noErr
    }
}
