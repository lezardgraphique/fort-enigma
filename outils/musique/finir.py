# Boucle sans couture (fondu de jonction), mastering léger, grain lo-fi, marges pour la boucle du navigateur.
import numpy as np, scipy.io.wavfile as w, scipy.signal as sg, json, subprocess, sys
inf = {x['nom']: x['boucle'] for x in json.load(open('midi/infos.json'))}
SR, MARGE, PAD = 44100, .4, 1.0
out = {}
for n, Lsec in inf.items():
    if len(sys.argv) > 1 and n not in sys.argv[1:]: continue
    sr, a = w.read(f'wav/{n}.wav'); a = a.astype(np.float64)
    p, L = int(round(SR * MARGE)), int(round(SR * Lsec))
    x = a[p:p + L].copy()                      # une boucle exacte (deuxième reprise)
    N = int(SR * .08); g = np.linspace(0, 1, N)[:, None]
    x[-N:] = x[-N:] * (1 - g) + a[p - N:p] * g  # la fin rejoint en douceur le début
    def circ(f, y):                             # filtre appliqué « en cercle » : la boucle reste parfaite
        t = np.concatenate([y[-SR:], y, y[:SR]]); return f(t)[SR:SR + len(y)]
    rng = np.random.default_rng(3)
    if n == 'lofi':
        b, c = sg.butter(2, 5200 / (SR / 2)); x = circ(lambda t: sg.lfilter(b, c, t, axis=0), x)
        h, k = sg.butter(1, 90 / (SR / 2), 'high'); x = circ(lambda t: sg.lfilter(h, k, t, axis=0), x)
        # vinyle : souffle doux + craquements épars
        sof = rng.normal(0, 1, (L, 2)); bb, cc = sg.butter(2, [800 / (SR / 2), 5000 / (SR / 2)], 'band'); sof = circ(lambda t: sg.lfilter(bb, cc, t, axis=0), sof)
        cr = np.zeros((L, 2)); idx = rng.choice(L, int(Lsec * 9), replace=False); cr[idx] = rng.normal(0, 1, (len(idx), 2)) * rng.choice([.3, 1, 2.5], len(idx))[:, None]
        hb, hc = sg.butter(2, 2500 / (SR / 2), 'high'); cr = circ(lambda t: sg.lfilter(hb, hc, t, axis=0), cr)
        x = x / np.sqrt(np.mean(x ** 2)); x = x + sof / np.sqrt(np.mean(sof ** 2)) * .012 + cr * .05
    if n == 'rock':
        x = x / np.abs(x).max(); x = np.tanh(x * 1.3) / np.tanh(1.3)
    # niveau commun puis limiteur doux
    x = x / np.sqrt(np.mean(x ** 2)) * .13
    x = np.tanh(x * 1.6) / 1.6
    x = x / max(1, np.abs(x).max() / .95)
    full = np.concatenate([x[-int(SR * PAD):], x, x[:int(SR * PAD)]])
    w.write(f'wav/{n}-fin.wav', SR, (full * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'wav/{n}-fin.wav', '-c:a', 'libmp3lame', '-b:a', '112k', f'sortie/{n}.mp3'], check=True)
    out[n] = {'debut': PAD, 'fin': round(PAD + L / SR, 6)}
    print(n, 'boucle %.2f s' % (L / SR))
try: old = json.load(open('sortie/boucles.json'))
except Exception: old = {}
old.update(out); json.dump(old, open('sortie/boucles.json', 'w'), indent=1)
