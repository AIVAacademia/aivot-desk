"""Música original y efectos para el promo, sintetizados con numpy.
Uso: python3 music.py out/sfx.json out/audio.wav [--solo-efectos]
"""
import json, sys, wave
SOLO_SFX = "--solo-efectos" in sys.argv
import numpy as np

SR = 44100
info = json.load(open(sys.argv[1]))
DUR = info["frames"] / info["fps"] + 0.3
N = int(DUR * SR)
rng = np.random.default_rng(7)

def t_(sec):
    return np.arange(int(sec * SR)) / SR

def env(n, a=0.005, d=0.2, s=0.0, r=0.05, hold=None):
    """Envolvente ADSR simple de n muestras."""
    out = np.zeros(n)
    A = max(1, int(a * SR)); D = max(1, int(d * SR)); R = max(1, int(r * SR))
    H = n - A - D - R if hold is None else int(hold * SR)
    H = max(0, H)
    seg = np.concatenate([np.linspace(0, 1, A), np.linspace(1, s, D), np.full(H, s), np.linspace(s, 0, R)])
    out[: min(n, len(seg))] = seg[:n]
    return out

def midi(m):
    return 440 * 2 ** ((m - 69) / 12)

def add(buf, x, at):
    i = int(at * SR)
    if i >= len(buf): return
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i]

def lowpass(x, k=0.15):
    y = np.zeros_like(x); acc = 0.0
    for i, v in enumerate(x):
        acc += k * (v - acc); y[i] = acc
    return y

music = np.zeros(N)
BPM = 112
beat = 60 / BPM
bar = 4 * beat
# I - vi - IV - V en Do mayor
chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]
roots = [36, 33, 29, 31]

def kick():
    tt = t_(0.35)
    f = 120 * np.exp(-tt * 18) + 45
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 9) * 0.9

def clap():
    tt = t_(0.18)
    n = rng.standard_normal(len(tt))
    n = n - lowpass(n, 0.3)
    return n * np.exp(-tt * 22) * 0.28

def hat():
    tt = t_(0.05)
    n = rng.standard_normal(len(tt))
    n = n - lowpass(n, 0.6)
    return n * np.exp(-tt * 90) * 0.12

def pluck(m, l=0.3, vol=0.16):
    tt = t_(l)
    f = midi(m)
    w = np.sign(np.sin(2 * np.pi * f * tt)) * 0.35 + np.sin(2 * np.pi * f * tt) * 0.65
    return w * np.exp(-tt * 9) * vol

def bass(m, l):
    tt = t_(l)
    f = midi(m)
    w = np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)
    return w * env(len(tt), 0.01, 0.1, 0.7, 0.08) * 0.32

def pad(ms, l):
    tt = t_(l)
    w = sum(np.sin(2 * np.pi * midi(m) * tt) + 0.5 * np.sin(2 * np.pi * midi(m) * 1.003 * tt) for m in ms)
    return w * env(len(tt), 0.3, 0.2, 0.8, 0.4) * 0.035

K, C, H = kick(), clap(), hat()
intro = 1.0  # la batería entra cuando AIVOT termina de bajar
nb = int(DUR / bar) + 1
for b in range(nb):
    t0 = b * bar
    ci = b % 4
    add(music, pad(chords[ci], bar), t0)
    for s in range(8):
        tt = t0 + s * beat / 2
        if tt > DUR - 4.6:
            continue
        if tt >= intro:
            if s in (0, 4) or (s == 7 and b % 2): add(music, K, tt)
            if s in (2, 6): add(music, C, tt)
            add(music, H * (1.0 if s % 2 else 0.6), tt)
        add(music, bass(roots[ci] + (12 if s in (3, 7) else 0), beat / 2 * 0.9), tt)
        arp = chords[ci] + [chords[ci][0] + 12]
        add(music, pluck(arp[[0, 1, 2, 3, 2, 1, 2, 3][s]] + 12, 0.28, 0.07), tt)

# final: acorde largo
add(music, pad([60, 64, 67, 72], 4.0) * 3, DUR - 4.6)
add(music, bass(36, 3.0), DUR - 4.6)

# ---------- efectos ----------
sfx = np.zeros(N)

def sweep(f0, f1, l, vol, shape="sine"):
    tt = t_(l)
    f = np.geomspace(f0, f1, len(tt))
    ph = 2 * np.pi * np.cumsum(f) / SR
    w = np.sin(ph) if shape == "sine" else np.sign(np.sin(ph)) * 0.5
    return w * env(len(tt), 0.003, l * 0.6, 0.0, l * 0.3) * vol

def noise_whoosh(l, vol, up=True):
    tt = t_(l)
    n = rng.standard_normal(len(tt))
    k = np.linspace(0.02, 0.35, len(tt)) if up else np.linspace(0.35, 0.02, len(tt))
    y = np.zeros_like(n); acc = 0.0
    for i, v in enumerate(n):
        acc += k[i] * (v - acc); y[i] = acc
    return y * np.sin(np.pi * np.linspace(0, 1, len(tt))) * vol

def bell(m, l, vol):
    tt = t_(l)
    f = midi(m)
    return (np.sin(2 * np.pi * f * tt) + 0.4 * np.sin(2 * np.pi * f * 2.76 * tt)) * np.exp(-tt * 5) * vol

def rain(l, vol):
    """Lluvia suave: ruido filtrado con gotas, que entra y se apaga."""
    n = int(l * SR)
    hiss = rng.standard_normal(n)
    hiss = lowpass(hiss, 0.25) - lowpass(hiss, 0.03)
    drops = np.zeros(n)
    for i in rng.integers(0, n - 2000, int(l * 40)):
        drops[i:i + 600] += np.sin(np.arange(600) * rng.uniform(0.15, 0.4)) * np.exp(-np.arange(600) / 90) * rng.uniform(0.2, 0.6)
    shape = np.minimum(1, np.minimum(np.arange(n) / (0.4 * SR), (n - np.arange(n)) / (1.4 * SR)))
    return (hiss * 1.6 + drops * 0.5) * shape * vol

SOUNDS = {
    "pop": lambda: sweep(500, 1300, 0.09, 0.22),
    "click": lambda: sweep(2200, 1500, 0.025, 0.25),
    "key": lambda: (rng.standard_normal(int(0.012 * SR)) * np.exp(-t_(0.012) * 300)) * 0.10,
    "send": lambda: sweep(700, 1600, 0.12, 0.2),
    "whoosh": lambda: noise_whoosh(0.32, 0.5, True),
    "close": lambda: noise_whoosh(0.22, 0.35, False),
    "swoosh": lambda: noise_whoosh(0.9, 0.7, True),
    "drop": lambda: sweep(900, 180, 0.5, 0.25),
    "tada": lambda: sum(np.pad(bell(m, 0.6, 0.12), (int(i * 0.07 * SR), int((3 - i) * 0.07 * SR))) for i, m in enumerate([72, 76, 79, 84])),
    "ding": lambda: bell(84, 1.0, 0.22) + np.pad(bell(79, 1.0, 0.2), (int(0.16 * SR), 0))[: int(SR)],
    "outro": lambda: noise_whoosh(0.7, 0.5, True),
    "rain": lambda: rain(3.2, 0.16),
}
for e in info["sfx"]:
    fn = SOUNDS.get(e["type"])
    if fn:
        add(sfx, fn(), e["t"] / 1000)

mix = sfx if SOLO_SFX else music * 0.85 + sfx
fade = int(0.8 * SR)
mix[-fade:] *= np.linspace(1, 0, fade)
mix /= max(1e-9, np.abs(mix).max()) / 0.89
pcm = (np.clip(mix, -1, 1) * 32767).astype(np.int16)
stereo = np.repeat(pcm[:, None], 2, axis=1)
with wave.open(sys.argv[2], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(stereo.tobytes())
print("audio", round(DUR, 2), "s")
