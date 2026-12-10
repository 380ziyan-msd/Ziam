// Ziam Sound Engine — the DSP that shapes full songs inside Ziam for Mac.
// Equalizer, bass (with psychoacoustic bass for laptop speakers), deep bass, treble, clear sound,
// lo-fi, stereo width, karaoke, 8D, spatial crossfeed, reverb, loudness boost and a safety limiter.
import Foundation
import os

/// RBJ biquad, transposed direct form II, one state per stereo channel.
struct BQ {
    var b0 = 1.0, b1 = 0.0, b2 = 0.0, a1 = 0.0, a2 = 0.0
    var l1 = 0.0, l2 = 0.0, r1 = 0.0, r2 = 0.0
    @inline(__always) mutating func L(_ x: Double) -> Double { let y = b0 * x + l1; l1 = b1 * x - a1 * y + l2; l2 = b2 * x - a2 * y; return y }
    @inline(__always) mutating func R(_ x: Double) -> Double { let y = b0 * x + r1; r1 = b1 * x - a1 * y + r2; r2 = b2 * x - a2 * y; return y }
    mutating func take(_ c: BQ) { b0 = c.b0; b1 = c.b1; b2 = c.b2; a1 = c.a1; a2 = c.a2 }
    mutating func reset() { l1 = 0; l2 = 0; r1 = 0; r2 = 0 }

    enum Kind { case peak, lowShelf, highShelf, lowPass, highPass }
    static func make(_ k: Kind, _ f: Double, _ q: Double, _ db: Double, _ sr: Double) -> BQ {
        if f <= 0 || f >= sr * 0.48 { return BQ() }
        if (k == .peak || k == .lowShelf || k == .highShelf) && abs(db) < 0.01 { return BQ() }
        let A = pow(10, db / 40), w = 2 * Double.pi * f / sr, c = cos(w), s = sin(w)
        let al = s / (2 * q), sa = 2 * sqrt(A) * (s / 2 * sqrt(2.0))
        var b0 = 1.0, b1 = 0.0, b2 = 0.0, a0 = 1.0, a1 = 0.0, a2 = 0.0
        switch k {
        case .peak:      b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A
        case .lowShelf:  b0 = A * ((A + 1) - (A - 1) * c + sa); b1 = 2 * A * ((A - 1) - (A + 1) * c); b2 = A * ((A + 1) - (A - 1) * c - sa)
                         a0 = (A + 1) + (A - 1) * c + sa; a1 = -2 * ((A - 1) + (A + 1) * c); a2 = (A + 1) + (A - 1) * c - sa
        case .highShelf: b0 = A * ((A + 1) + (A - 1) * c + sa); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - sa)
                         a0 = (A + 1) - (A - 1) * c + sa; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - sa
        case .lowPass:   b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al
        case .highPass:  b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al
        }
        return BQ(b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0)
    }
}

/// Small Freeverb-style room (4 combs + 2 allpasses per side).
final class Room {
    struct Line { var buf: UnsafeMutablePointer<Double>; var len: Int; var i = 0; var filt = 0.0 }
    var combs: [Line] = [], alls: [Line] = []
    var feedback = 0.84, damp = 0.3
    init(sr: Double) {
        let k = sr / 44100
        for (n, base) in [1116, 1188, 1277, 1356, 1139, 1211, 1300, 1379].enumerated() {
            let len = max(8, Int(Double(base + (n >= 4 ? 23 : 0)) * k))
            let p = UnsafeMutablePointer<Double>.allocate(capacity: len); p.initialize(repeating: 0, count: len)
            combs.append(Line(buf: p, len: len))
        }
        for base in [556, 441, 579, 464] {
            let len = max(8, Int(Double(base) * k))
            let p = UnsafeMutablePointer<Double>.allocate(capacity: len); p.initialize(repeating: 0, count: len)
            alls.append(Line(buf: p, len: len))
        }
    }
    deinit { (combs + alls).forEach { $0.buf.deallocate() } }
    @inline(__always) func run(_ x: Double) -> (Double, Double) {
        let input = x * 0.03
        var l = 0.0, r = 0.0
        for j in 0..<8 {
            var c = combs[j]
            let o = c.buf[c.i]
            c.filt = o * (1 - damp) + c.filt * damp
            c.buf[c.i] = input + c.filt * feedback
            c.i += 1; if c.i >= c.len { c.i = 0 }
            combs[j] = c
            if j < 4 { l += o } else { r += o }
        }
        for j in 0..<4 {
            var a = alls[j]
            let b = a.buf[a.i], v = j < 2 ? l : r
            let o = b - v
            a.buf[a.i] = v + b * 0.5
            a.i += 1; if a.i >= a.len { a.i = 0 }
            alls[j] = a
            if j < 2 { l = o } else { r = o }
        }
        return (l, r)
    }
}

/// Everything the audio thread needs, smoothed per sample so changes are instant but click-free.
struct Gains {
    var pre = 1.0, hb = 0.0, out = 1.0, width = 1.0, kar = 0.0, wet = 0.0, dry = 1.0
    var d8 = 0.0, rate = 0.15, cf = 0.0, mix = 0.0
}

final class FXDSP {
    static let NF = 20, NA = 11
    private var f = [BQ](repeating: BQ(), count: NF), pf = [BQ](repeating: BQ(), count: NF)
    private var aux = [BQ](repeating: BQ(), count: NA), paux = [BQ](repeating: BQ(), count: NA)
    private var T = Gains(), tg = Gains(), g = Gains()
    private var revFb = 0.84, pRevFb = 0.84
    private var dirty = false
    private let lock: UnsafeMutablePointer<os_unfair_lock> = { let p = UnsafeMutablePointer<os_unfair_lock>.allocate(capacity: 1); p.initialize(to: os_unfair_lock()); return p }()
    private(set) var sr = 48000.0
    private var room = Room(sr: 48000)
    private var phase = 0.0, env = 0.0, k = 0.001, rel = 0.999
    private var envLo = 0.0, atkLo = 0.99, relLo = 0.999
    private var last: [String: Any] = [:]
    private var kind = "speakers"
    /// true when the settings actually change the sound (no need to touch the audio otherwise)
    private(set) var shaping = false
    private(set) var active = false

    /// Called before the audio starts (never while it runs).
    func prepare(sampleRate: Double) {
        sr = sampleRate > 0 ? sampleRate : 48000
        room = Room(sr: sr)
        for i in 0..<FXDSP.NF { f[i].reset() }
        for i in 0..<FXDSP.NA { aux[i].reset() }
        k = 1 - exp(-1 / (0.025 * sr))          // ~25 ms smoothing: instant to the ear, no clicks
        rel = exp(-1 / (0.12 * sr))             // limiter release
        atkLo = exp(-1 / (0.004 * sr)); relLo = exp(-1 / (0.16 * sr))
        env = 0; envLo = 0; phase = 0
        configure(last, output: kind)
        os_unfair_lock_lock(lock); f = pf; aux = paux; tg = T; g = T; g.mix = 0; revFb = pRevFb; dirty = false; os_unfair_lock_unlock(lock)
    }

    /// Settings come straight from the web app (same names as its sound engine).
    func configure(_ s: [String: Any], output: String) {
        last = s; kind = output
        func d(_ k: String, _ def: Double) -> Double { (s[k] as? NSNumber)?.doubleValue ?? def }
        func b(_ k: String) -> Bool { (s[k] as? NSNumber)?.boolValue ?? false }
        let on = (s["enabled"] as? NSNumber)?.boolValue ?? true
        let spk = output == "speakers"
        let hp = on && b("headphones")
        let eq = (s["eq"] as? [NSNumber])?.map { $0.doubleValue } ?? Array(repeating: 0, count: 10)
        let bass = on ? d("bass", 0) : 0, bp = max(0, bass)
        let sb = hp ? d("subBass", 0) : 0
        let sp = hp ? d("spatial", 0) : 0
        let treble = on ? d("treble", 0) : 0
        let clear = on && b("clear"), lofi = on && b("lofi")
        let freqs = [32.0, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
        var nf = [BQ]()
        for i in 0..<10 { nf.append(.make(.peak, freqs[i], 1.1, on && i < eq.count ? eq[i] : 0, sr)) }
        // BASS — laptop speakers can't move air below ~100 Hz: there the boost goes to the
        // punchy range plus generated harmonics (the ear hears the missing low notes).
        // Headphones and real speakers get the true lows.
        nf.append(.make(.lowShelf, spk ? 135 : 100, 0.7, bass > 0 ? bass * (spk ? 0.6 : 0.95) : bass, sr))
        nf.append(.make(.peak, spk ? 118 : 62, spk ? 1.2 : 0.9, bass > 0 ? bass * (spk ? 0.55 : 0.45) : bass * 0.3, sr))
        nf.append(.make(.peak, 42, 0.8, spk ? 0 : sb, sr))
        nf.append(.make(.peak, 85, 1.0, spk ? sb * 0.35 : sb * 0.45, sr))
        nf.append(.make(.highShelf, 7000, 0.7, treble, sr))
        nf.append(.make(.peak, 320, 1.0, (clear ? -2.5 : 0) - min(3.5, bp * 0.16), sr))
        nf.append(.make(.peak, 3200, 1.0, (clear ? 3 : 0) + min(2.5, bp * 0.11), sr))
        nf.append(.make(.highShelf, 12000, 0.7, clear ? 2.5 : 0, sr))
        nf.append(lofi ? .make(.lowPass, 3400, 0.707, 0, sr) : BQ())
        nf.append(lofi ? .make(.highPass, 180, 0.707, 0, sr) : spk && bp > 0 ? .make(.highPass, 55, 0.707, 0, sr) : BQ())
        let na: [BQ] = [
            .make(.lowPass, spk ? 150 : 90, 0.707, 0, sr), .make(.lowPass, spk ? 150 : 90, 0.707, 0, sr),
            .make(.highPass, spk ? 160 : 100, 0.707, 0, sr), .make(.lowPass, 700, 0.707, 0, sr),
            .make(.lowPass, 160, 0.707, 0, sr), .make(.lowPass, 700, 0.707, 0, sr), .make(.lowPass, 700, 0.707, 0, sr),
            // 150 Hz Linkwitz-Riley crossover: the bass gets its own limiter, the voice keeps its level
            .make(.lowPass, 150, 0.707, 0, sr), .make(.lowPass, 150, 0.707, 0, sr),
            .make(.highPass, 150, 0.707, 0, sr), .make(.highPass, 150, 0.707, 0, sr),
        ]
        let lowPeak = spk ? bp * 0.7 + sb * 0.3 : bp * 0.95 + sb * 1.1
        let head = lowPeak * 0.45
        let boost = max(1, min(3, d("boost", 1)))
        let rev = on ? min(1, d("reverb", 0) + sp * 0.18) : 0
        var t = Gains()
        t.pre = pow(10, ((on ? d("preamp", 0) : 0) - head) / 20)
        t.hb = spk ? bp / 24 * 0.9 + sb / 24 * 0.5 : sb / 24 * 0.2
        t.out = pow(10, ((on && b("normalize") ? 5 + head * 0.5 : head * 0.9)) / 20) * (on ? boost : 1)
        t.width = (on ? d("width", 1) : 1) * (1 + sp * 0.35)
        t.kar = on ? max(0, min(1, d("karaoke", 0))) : 0
        t.wet = rev * 1.3; t.dry = 1 - rev * 0.45
        t.d8 = on ? max(0, min(1, d("eightD", 0))) * 0.9 : 0
        t.rate = d("eightDRate", 0.15)
        t.cf = sp * 0.3
        let room = d("room", 2.2)
        shaping = on && (bass != 0 || sb > 0 || sp > 0 || treble != 0 || clear || lofi || rev > 0 || boost > 1 || t.kar > 0
            || abs(t.width - 1) > 0.01 || t.d8 > 0 || b("normalize") || d("preamp", 0) != 0 || eq.contains { $0 != 0 })
        active = ((s["active"] as? NSNumber)?.boolValue ?? false) && shaping
        t.mix = active ? 1 : 0
        os_unfair_lock_lock(lock)
        pf = nf; paux = na; T = t; pRevFb = 0.7 + 0.27 * max(0, min(1, (room - 0.5) / 4.5)); dirty = true
        os_unfair_lock_unlock(lock)
    }

    /// Audio thread. Processes `n` stereo frames in place.
    func process(_ L: UnsafeMutablePointer<Double>, _ R: UnsafeMutablePointer<Double>, _ n: Int) {
        if os_unfair_lock_trylock(lock) {
            if dirty {
                for i in 0..<FXDSP.NF { f[i].take(pf[i]) }
                for i in 0..<FXDSP.NA { aux[i].take(paux[i]) }
                tg = T; revFb = pRevFb; dirty = false
            }
            os_unfair_lock_unlock(lock)
        }
        room.feedback = revFb
        let thr = 0.93, twoPi = 2 * Double.pi
        f.withUnsafeMutableBufferPointer { F in
        aux.withUnsafeMutableBufferPointer { X in
            for i in 0..<n {
                g.pre += (tg.pre - g.pre) * k; g.hb += (tg.hb - g.hb) * k; g.out += (tg.out - g.out) * k
                g.width += (tg.width - g.width) * k; g.kar += (tg.kar - g.kar) * k; g.wet += (tg.wet - g.wet) * k
                g.dry += (tg.dry - g.dry) * k; g.d8 += (tg.d8 - g.d8) * k; g.cf += (tg.cf - g.cf) * k; g.mix += (tg.mix - g.mix) * k
                let dl = L[i], dr = R[i]
                if g.mix < 0.0005 && tg.mix == 0 { continue }   // bypassed: untouched audio
                var l = dl * g.pre, r = dr * g.pre
                for j in 0..<FXDSP.NF { l = F[j].L(l); r = F[j].R(r) }
                // psychoacoustic bass: harmonics of the low notes, so small speakers "play" them
                if g.hb > 0.0005 || tg.hb > 0 {
                    let m = (dl + dr) * 0.5 * g.pre
                    let lo = X[1].L(X[0].L(m))
                    let h = tanh(lo * 2.5) * 0.5 + abs(lo) * 0.35
                    let band = X[3].L(X[2].L(h))
                    l += band * g.hb; r += band * g.hb
                }
                // stereo: width, karaoke (centre voice out, bass kept), spatial crossfeed
                let mid = (l + r) * 0.5, side = (l - r) * 0.5
                let lowMid = X[4].L(mid)
                let m2 = mid * (1 - g.kar) + lowMid * g.kar
                let s2 = side * g.width
                l = m2 + s2; r = m2 - s2
                if g.cf > 0.0005 { let cl = X[5].L(r), cr = X[6].R(l); l += cl * g.cf; r += cr * g.cf }
                if g.wet > 0.0005 { let (wl, wr) = room.run((l + r) * 0.5); l = l * g.dry + wl * g.wet; r = r * g.dry + wr * g.wet }
                if g.d8 > 0.0005 {
                    phase += tg.rate / sr; if phase > 1 { phase -= 1 }
                    let a = (sin(twoPi * phase) * g.d8 + 1) * Double.pi / 4
                    let mo = (l + r) * 0.5
                    l = (l * (1 - g.d8 * 0.6) + mo * g.d8 * 0.6) * cos(a) * 1.414
                    r = (r * (1 - g.d8 * 0.6) + mo * g.d8 * 0.6) * sin(a) * 1.414
                }
                l *= g.out; r *= g.out
                // bass band limited on its own (at most two thirds of the headroom): big bass, voice untouched
                let lowL = X[8].L(X[7].L(l)), lowR = X[8].R(X[7].R(r))
                let hiL = X[10].L(X[9].L(l)), hiR = X[10].R(X[9].R(r))
                let pl = max(abs(lowL), abs(lowR))
                envLo = pl > envLo ? atkLo * envLo + (1 - atkLo) * pl : relLo * envLo + (1 - relLo) * pl
                let gLo = envLo > 0.65 ? 0.65 / envLo : 1
                l = lowL * gLo + hiL; r = lowR * gLo + hiR
                // limiter: never distorts the speakers, however hard the bass and boost are pushed
                let pk = max(abs(l), abs(r))
                env = pk > env ? pk : env * rel + pk * (1 - rel)
                if env > thr { let gr = thr / env; l *= gr; r *= gr }
                if !l.isFinite || !r.isFinite { for j in 0..<FXDSP.NF { F[j].reset() }; for j in 0..<FXDSP.NA { X[j].reset() }; env = 0; l = 0; r = 0 }
                l = max(-1, min(1, l)); r = max(-1, min(1, r))
                L[i] = dl + (l - dl) * g.mix; R[i] = dr + (r - dr) * g.mix
            }
        }}
    }
}
