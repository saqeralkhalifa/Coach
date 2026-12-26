#!/usr/bin/env python3
"""Composes the original action tracks used under the spotlight reels.
Written for Dr. Saqer AlKhalifa's Team Bahrain Triathlon reels, 26 December 2026. Every sound is
synthesized here, so the tracks belong to him outright and carry no third party rights.
Usage: python3 make_tracks.py OUTDIR
Writes OUTDIR/<name>.m4a for each style and OUTDIR/tracks.json with the timing the reel builder
needs: bpm, bar length, the drop (where the photo cuts start), the card time and the length.
Every track has the same shape: a two bar build, a drop of eight bars and a final hit."""
import json, os, subprocess, sys, tempfile
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

SR = 44100


def song(seed, bpm):
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    bar = 4 * beat
    n = int(SR * (11 * bar + 2.2))
    L = np.zeros(n); R = np.zeros(n); duck = np.ones(n)
    S = dict(rng=rng, beat=beat, bar=bar, n=n, L=L, R=R, duck=duck)
    return S


def t(n): return np.arange(n) / SR
def at(s): return int(s * SR)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR / 2 - 100), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def saw(f, n, det=0.0): return 2 * ((np.cumsum(np.full(n, f * (1 + det)) / SR)) % 1) - 1


def add(S, sig, start, gain=1.0, pan=0.0):
    s = at(start)
    if s >= S['n']: return
    e = min(S['n'], s + len(sig)); sig = sig[:e - s] * gain
    S['L'][s:e] += sig * (1 - max(pan, 0)); S['R'][s:e] += sig * (1 + min(pan, 0))


def sidechain(S, start, depth=0.75, speed=14):
    s = at(start); e = min(S['n'], s + at(S['beat']))
    S['duck'][s:e] = np.minimum(S['duck'][s:e], 1 - depth * np.exp(-t(e - s) * speed))


# drum and effect voices
def kick(rng, punch=1.6):
    n = at(0.45); tt = t(n); f = 45 + 110 * np.exp(-tt * 28)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 7)
    s += 0.5 * hp(rng.standard_normal(n), 2000) * np.exp(-tt * 300)
    return np.tanh(s * punch)
def clap(rng):
    n = at(0.3); tt = t(n); env = 0.5 * np.exp(-tt * 14)
    for d in (0, 0.011, 0.022): env = env + (tt >= d) * np.exp(-np.maximum(tt - d, 0) * 60)
    return bp(rng.standard_normal(n), 900, 4000) * env
def snare(rng, body=190, tail=25):
    n = at(0.35); tt = t(n)
    return (bp(rng.standard_normal(n), 1500, 8000) * np.exp(-tt * tail)
            + 0.7 * np.sin(2 * np.pi * body * tt) * np.exp(-tt * 30))
def hat(rng, open_=False):
    n = at(0.25 if open_ else 0.06); tt = t(n)
    return hp(rng.standard_normal(n), 7000) * np.exp(-tt * (14 if open_ else 80))
def crash(rng, dur=1.8):
    n = at(dur); return hp(rng.standard_normal(n), 4500) * np.exp(-t(n) * 2.5)
def tom(rng, f0, dur=0.5):
    n = at(dur); tt = t(n); f = f0 * (1 + 0.6 * np.exp(-tt * 20))
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 6)
    return np.tanh(1.5 * (s + 0.15 * lp(rng.standard_normal(n), 1500) * np.exp(-tt * 30)))
def taiko(rng, f0=70, dur=1.0):
    n = at(dur); tt = t(n); f = f0 * (1 + 0.4 * np.exp(-tt * 12))
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 4)
    s += 0.4 * lp(rng.standard_normal(n), 800) * np.exp(-tt * 18)
    return np.tanh(2 * s)
def boom(dur=1.6):
    n = at(dur); tt = t(n); f = 30 + 70 * np.exp(-tt * 6)
    return np.tanh(2 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 2.2))
def riser(rng, dur):
    n = at(dur); tt = t(n); k = (tt / tt[-1]) ** 2
    s = bp(rng.standard_normal(n), 300, 6000) * k
    return s + 0.3 * np.sin(2 * np.pi * np.cumsum(200 + 1400 * k) / SR) * k


# pitched voices
def pluck(m, dur, cutoff=3000):
    n = at(dur); tt = t(n)
    s = 0.5 * (np.sign(np.sin(2 * np.pi * hz(m) * tt)) + saw(hz(m), n, 0.004))
    return lp(s, cutoff) * np.exp(-tt * 10)
def supersaw(ms, dur, cutoff=5000):
    n = at(dur); s = np.zeros(n)
    for m in ms:
        for d in (-0.012, -0.005, 0, 0.005, 0.012): s += saw(hz(m), n, d)
    s = lp(s / (len(ms) * 5), cutoff)
    return s * np.minimum(1, t(n) / 0.01) * np.clip((dur - t(n)) / 0.05, 0, 1)
def bassnote(m, dur, cutoff=700):
    n = at(dur); tt = t(n)
    s = saw(hz(m), n) + saw(hz(m), n, 0.006) + 0.6 * np.sin(2 * np.pi * hz(m - 12) * tt)
    s = lp(s, cutoff, 4) * np.minimum(1, tt / 0.004) * np.clip((dur - tt) / 0.01, 0, 1)
    return np.tanh(1.5 * s) * 0.6
def guitar(ms, dur, palm=False):
    # distorted power chord: detuned saws through hard clipping and a cabinet style band pass
    n = at(dur); tt = t(n); s = np.zeros(n)
    for m in ms:
        for d in (-0.004, 0.003): s += saw(hz(m), n, d)
    s = np.tanh(6 * s) * (np.exp(-tt * 18) if palm else np.clip((dur - tt) / 0.03, 0, 1))
    return bp(s, 90, 3800) * 0.5
def strings(m, dur):
    n = at(dur); tt = t(n); s = np.zeros(n)
    for d in (-0.006, 0, 0.006): s += saw(hz(m), n, d) * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * tt))
    return lp(s / 3, 2500) * np.minimum(1, tt / 0.015) * np.exp(-tt * 3)
def braam(ms, dur):
    n = at(dur); tt = t(n); s = np.zeros(n)
    for m in ms:
        for d in (-0.01, 0, 0.01): s += saw(hz(m), n, d)
    cut = 300 + 2200 * np.exp(-tt * 1.5)
    out = np.zeros(n); blk = 2048
    for i in range(0, n, blk):
        out[i:i + blk] = lp(s[i:i + blk], cut[i])
    return np.tanh(2 * out / len(ms)) * np.minimum(1, tt / 0.05) * np.exp(-tt * 0.9)


def master(S, drop, end, sat=1.3):
    L, R, n = S['L'], S['R'], S['n']
    dl = at(S['beat'] * 0.75)
    L2, R2 = L.copy(), R.copy()
    L2[dl:] += 0.16 * hp(R[:-dl], 400); R2[dl:] += 0.16 * hp(L[:-dl], 400)
    d = np.where(np.arange(n) >= at(drop), S['duck'], 1) ** 0.6
    mix = np.tanh(np.stack([L2 * d, R2 * d], 1) * sat)[: at(end + 1.8)]
    mix *= np.minimum(1, (len(mix) - np.arange(len(mix))) / at(0.4))[:, None]
    return mix / (np.abs(mix).max() / 0.93)


def electro(seed, bpm, chords, roots, hook, transpose=0):
    S = song(seed, bpm); rng, beat, bar = S['rng'], S['beat'], S['bar']
    chords = [[x + transpose for x in c] for c in chords]; roots = [r + transpose for r in roots]
    drop = 2 * bar
    for b in range(2):
        ch = chords[b]
        for i in range(16):
            m = ch[i % 3] + (12 if i % 4 == 3 else 0)
            add(S, pluck(m, beat / 2, 1200 + 2500 * (b * 16 + i) / 32), b * bar + i * beat / 4, 0.25, 0.3 if i % 2 else -0.3)
        for i in range(8): add(S, hat(rng), b * bar + i * beat / 2 + beat / 2, 0.12)
    add(S, riser(rng, drop), 0, 0.22)
    for i in range(16): add(S, snare(rng), bar + i * beat / 4, 0.12 + 0.25 * i / 16)
    add(S, boom(), drop, 0.8); add(S, crash(rng, 1.2), drop, 0.12)
    for b in range(2, 11):
        b0 = b * bar; ci = (b - 2) % 4; ch = chords[ci]; root = roots[ci]; last = b == 10
        for k in range(4):
            tb = b0 + k * beat
            if not (last and k >= 2):
                add(S, kick(rng), tb, 0.95); sidechain(S, tb)
            if k in (1, 3) and not last: add(S, clap(rng), tb, 0.45, 0.05)
            add(S, hat(rng, True), tb + beat / 2, 0.1, 0.2)
            for j in range(4): add(S, hat(rng), tb + j * beat / 4, 0.06 + (0.03 if j % 2 else 0), -0.25)
            for j in (1, 2, 3): add(S, bassnote(root + (12 if (j == 3 and k % 2) else 0), beat / 4 * 0.9), tb + j * beat / 4, 0.9)
        pad = supersaw([x + 12 for x in ch] + [ch[0]], bar if not last else bar / 2)
        add(S, pad, b0, 0.16, -0.6); add(S, np.concatenate([np.zeros(at(0.012)), pad]), b0, 0.16, 0.6)
        for i, step in enumerate(hook):
            add(S, pluck(ch[[2, 1, 2, 0, 1, 2][i % 6]] + 12, beat / 3, 4500), b0 + step * beat / 4, 0.22, 0.25 if i % 2 else -0.25)
        if last:
            for i in range(8): add(S, snare(rng), b0 + 2 * beat + i * beat / 4, 0.2 + 0.3 * i / 8)
    end = 11 * bar
    add(S, boom(), end, 0.9); add(S, kick(rng), end, 1.0)
    add(S, supersaw([chords[0][0], chords[0][2], chords[0][0] + 12, chords[0][1] + 12], 1.8) * np.exp(-t(at(1.8)) * 1.6), end, 0.3)
    add(S, crash(rng), end, 0.1)
    return master(S, drop, end, 1.4), dict(bpm=bpm, bar=bar, drop=drop, card=9 * bar, end=end + 1.8)


def rock(seed, bpm, transpose=0):
    S = song(seed, bpm); rng, beat, bar = S['rng'], S['beat'], S['bar']
    drop = 2 * bar
    riff = [40, 40, 43, 40, 45, 43, 40, 38]  # E minor, power chords on the root
    riff = [r + transpose for r in riff]
    # build: palm muted eighths on the root with a tom build and a riser
    for b in range(2):
        for i in range(8):
            add(S, guitar([riff[0], riff[0] + 7], beat / 2, palm=True), b * bar + i * beat / 2, 0.35 + 0.2 * (b * 8 + i) / 16, -0.4)
            add(S, guitar([riff[0], riff[0] + 7], beat / 2, palm=True), b * bar + i * beat / 2 + 0.01, 0.35 + 0.2 * (b * 8 + i) / 16, 0.4)
        add(S, kick(rng, 1.2), b * bar, 0.8)
    for i in range(8): add(S, tom(rng, [220, 220, 180, 180, 140, 140, 110, 110][i]), bar + 2 * beat + i * beat / 4, 0.5)
    add(S, riser(rng, drop), 0, 0.12)
    add(S, crash(rng), drop, 0.25); add(S, boom(), drop, 0.6)
    for b in range(2, 11):
        b0 = b * bar; last = b == 10
        for k in range(4):
            tb = b0 + k * beat
            if not (last and k >= 2):
                add(S, kick(rng, 1.3), tb, 0.9); sidechain(S, tb, 0.35, 10)
                if k in (0, 2): add(S, kick(rng, 1.3), tb + beat / 2 + beat / 4, 0.6)
            if k in (1, 3) and not last: add(S, snare(rng, 200, 14), tb, 0.6)
            for j in range(2): add(S, hat(rng, j == 1), tb + j * beat / 2, 0.08, 0.3)
        for i in range(8):
            if last and i >= 4: break
            r = riff[i]
            pc = [r, r + 7, r + 12]
            add(S, guitar(pc, beat / 2 * 0.95, palm=(i % 2 == 1)), b0 + i * beat / 2, 0.45, -0.45)
            add(S, guitar(pc, beat / 2 * 0.95, palm=(i % 2 == 1)), b0 + i * beat / 2 + 0.012, 0.45, 0.45)
            add(S, bassnote(r - 12, beat / 2 * 0.9, 900), b0 + i * beat / 2, 0.9)
        if b % 2 == 0: add(S, crash(rng, 1.2), b0, 0.12, 0.3)
        if last:
            for i in range(8): add(S, tom(rng, [260, 230, 200, 170, 150, 130, 110, 90][i]), b0 + 2 * beat + i * beat / 4, 0.55)
    end = 11 * bar
    add(S, kick(rng), end, 1.0); add(S, crash(rng, 2.0), end, 0.3); add(S, boom(), end, 0.7)
    add(S, guitar([riff[0], riff[0] + 7, riff[0] + 12], 1.8) * np.exp(-t(at(1.8)) * 1.4), end, 0.5)
    return master(S, drop, end, 1.2), dict(bpm=bpm, bar=bar, drop=drop, card=9 * bar, end=end + 1.8)


def cinematic(seed, bpm, transpose=0):
    S = song(seed, bpm); rng, beat, bar = S['rng'], S['beat'], S['bar']
    drop = 2 * bar
    prog = [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]]  # Dm Bb C A
    prog = [[x + transpose for x in c] for c in prog]
    # build: string ostinato getting louder, taiko on the downbeats, riser
    for b in range(2):
        ch = prog[b]
        for i in range(16):
            add(S, strings(ch[0] + 12 if i % 2 == 0 else ch[2] + 12, beat / 4), b * bar + i * beat / 4, 0.18 + 0.15 * (b * 16 + i) / 32, 0.3 if i % 2 else -0.3)
        add(S, taiko(rng), b * bar, 0.6); add(S, taiko(rng, 90, 0.6), b * bar + 2.5 * beat, 0.4)
    add(S, riser(rng, drop), 0, 0.2)
    for i in range(8): add(S, taiko(rng, 110, 0.4), bar + 2 * beat + i * beat / 4, 0.3 + 0.3 * i / 8)
    add(S, braam([prog[0][0] - 12, prog[0][0] - 5, prog[0][0]], 2.5), drop, 0.6); add(S, boom(2.0), drop, 0.8)
    pattern = [0, 0.75, 1.5, 2, 3, 3.5]  # taiko pattern in beats
    for b in range(2, 11):
        b0 = b * bar; ch = prog[(b - 2) % 4]; last = b == 10
        for p in pattern:
            if last and p >= 2: break
            add(S, taiko(rng, 70 if p in (0, 2) else 95, 0.7), b0 + p * beat, 0.6 if p in (0, 2) else 0.4)
            if p in (0, 2): sidechain(S, b0 + p * beat, 0.3, 8)
        for k in (1, 3):
            if not last: add(S, snare(rng, 180, 10), b0 + k * beat, 0.35)
        for i in range(16):
            if last and i >= 8: break
            add(S, strings([ch[0], ch[2], ch[1] + 12, ch[2]][i % 4] + 12, beat / 4), b0 + i * beat / 4, 0.3, 0.35 if i % 2 else -0.35)
            add(S, bassnote(ch[0] - 12, beat / 4 * 0.85, 500), b0 + i * beat / 4, 0.5)
        if b in (2, 6): add(S, braam([ch[0] - 12, ch[0] - 5, ch[0]], bar), b0, 0.35)
        if b % 2 == 0: add(S, supersaw([x + 12 for x in ch], bar * 2, 3000), b0, 0.12)
        if last:
            for i in range(8): add(S, taiko(rng, 120 - 6 * i, 0.4), b0 + 2 * beat + i * beat / 4, 0.4 + 0.3 * i / 8)
    end = 11 * bar
    add(S, braam([prog[0][0] - 12, prog[0][0] - 5, prog[0][0], prog[0][1]], 2.0), end, 0.7)
    add(S, taiko(rng, 60, 1.6), end, 0.9); add(S, crash(rng, 2.0), end, 0.15); add(S, boom(2.0), end, 0.8)
    return master(S, drop, end, 1.25), dict(bpm=bpm, bar=bar, drop=drop, card=9 * bar, end=end + 1.8)


def breaks(seed, bpm, transpose=0):
    # drum and bass: fast breakbeat over a rolling reese bass
    S = song(seed, bpm); rng, beat, bar = S['rng'], S['beat'], S['bar']
    drop = 2 * bar
    roots = [x + transpose for x in [41, 41, 39, 36]]  # F minor feel
    for b in range(2):
        for i in range(16):
            add(S, pluck([65, 68, 72, 75][i % 4] + transpose, beat / 3, 900 + 3000 * (b * 16 + i) / 32), b * bar + i * beat / 4, 0.2, 0.3 if i % 2 else -0.3)
        for i in range(8): add(S, hat(rng), b * bar + i * beat / 2, 0.1)
    add(S, riser(rng, drop), 0, 0.22)
    for i in range(16): add(S, snare(rng, 220, 30), bar + i * beat / 4, 0.1 + 0.3 * i / 16)
    add(S, boom(), drop, 0.8); add(S, crash(rng, 1.4), drop, 0.15)
    # classic two step: kick on 1 and the and of 2, snare on 2 and 4
    kicks = [0, 1.5, 2.5]; snares = [1, 3]
    for b in range(2, 11):
        b0 = b * bar; root = roots[(b - 2) % 4]; last = b == 10
        for p in kicks:
            if last and p >= 2: continue
            add(S, kick(rng, 1.4), b0 + p * beat, 0.9); sidechain(S, b0 + p * beat, 0.5, 18)
        for p in snares:
            if not last: add(S, snare(rng, 200, 20), b0 + p * beat, 0.6)
        add(S, snare(rng, 200, 40), b0 + 3.75 * beat, 0.18)
        for i in range(8): add(S, hat(rng, i == 3), b0 + i * beat / 2 + beat / 4, 0.08, 0.25)
        n = at(bar if not last else bar / 2); tt = t(n)
        reese = saw(hz(root), n, -0.01) + saw(hz(root), n, 0.01) + 0.8 * np.sin(2 * np.pi * hz(root - 12) * tt)
        cut = 300 + 900 * (0.5 + 0.5 * np.sin(2 * np.pi * tt / (2 * beat)))
        out = np.zeros(n); blk = 1024
        for i in range(0, n, blk): out[i:i + blk] = lp(reese[i:i + blk], cut[i], 4)
        add(S, np.tanh(1.8 * out) * 0.5, b0, 0.8)
        if b % 2 == 0: add(S, supersaw([root + 24, root + 27, root + 31], bar * 2 if not last else bar / 2, 3500), b0, 0.12, 0.2)
        for i, step in enumerate([0, 3, 6, 8, 11, 14]):
            if last and step >= 8: break
            add(S, pluck(root + 24 + [7, 3, 0, 7, 10, 12][i], beat / 3, 5000), b0 + step * beat / 4, 0.15, 0.3 if i % 2 else -0.3)
        if last:
            for i in range(8): add(S, snare(rng, 220, 30), b0 + 2 * beat + i * beat / 4, 0.2 + 0.3 * i / 8)
    end = 11 * bar
    add(S, boom(), end, 0.9); add(S, kick(rng), end, 1.0); add(S, crash(rng, 2.0), end, 0.15)
    add(S, supersaw([roots[0] + 12, roots[0] + 19, roots[0] + 24], 1.8) * np.exp(-t(at(1.8)) * 1.6), end, 0.3)
    return master(S, drop, end, 1.35), dict(bpm=bpm, bar=bar, drop=drop, card=9 * bar, end=end + 1.8)


TRACKS = [
    ("electro-drive", "energetic electronic, D minor, 140 bpm",
     lambda: electro(7, 140, [[62, 65, 69], [58, 62, 65], [65, 69, 72], [60, 64, 67]], [38, 34, 41, 36], [0, 3, 6, 10, 12, 14])),
    ("rock-riff", "distorted guitar riff with live style drums, E minor, 150 bpm", lambda: rock(11, 150)),
    ("cinematic-taiko", "cinematic build with taiko drums, strings and brass hits, D minor, 120 bpm", lambda: cinematic(5, 120)),
    ("drum-and-bass", "fast breakbeat over a rolling bass, F minor, 172 bpm", lambda: breaks(3, 172)),
    ("electro-rise", "bright electronic, A minor, 128 bpm",
     lambda: electro(21, 128, [[69, 72, 76], [65, 69, 72], [67, 71, 74], [64, 67, 71]], [45, 41, 43, 40], [0, 2, 6, 8, 11, 14])),
]


def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    meta = []
    for name, desc, fn in TRACKS:
        mix, info = fn()
        with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
            wavfile.write(tmp.name, SR, (mix * 32767).astype(np.int16))
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp.name, "-af", "loudnorm=I=-12:TP=-1",
                            "-ar", "44100", "-c:a", "aac", "-b:a", "192k", os.path.join(out, name + ".m4a")], check=True)
        info = {k: round(v, 4) for k, v in info.items()}
        meta.append({"file": name + ".m4a", "style": desc, **info})
        print(name, info)
    json.dump(meta, open(os.path.join(out, "tracks.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
