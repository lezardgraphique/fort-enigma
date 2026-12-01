#!/usr/bin/env python3
"""Fort Énigma — génère les visuels Google Play et réseaux sociaux à partir des décors du jeu.

    python3 outils/generer-visuels.py            # écrit dans play-store/graphiques et reseaux-sociaux
Police : Cinzel (Google Fonts, licence OFL) — placer Cinzel[wght].ttf dans outils/ ou passer CINZEL=chemin.
"""
import os, pathlib
from PIL import Image, ImageDraw, ImageFilter, ImageFont

R = pathlib.Path(__file__).resolve().parent.parent
POLICE = os.environ.get("CINZEL") or next((str(p) for p in [R / "outils" / "Cinzel.ttf", pathlib.Path("/tmp/Cinzel.ttf")] if p.exists()), None)
CREME, AMBRE, FOND = (255, 233, 194), (227, 189, 76), (15, 18, 26)
EMB = Image.open(R / "icone-512.png").convert("RGBA")


def police(taille, graisse=b"Bold"):
    f = ImageFont.truetype(POLICE, taille)
    try: f.set_variation_by_name(graisse)
    except Exception: pass
    return f


def ajuste(txt, taille, maxw, esp=0, graisse=b"Bold"):
    """police réduite jusqu'à ce que le texte tienne dans maxw"""
    while taille > 12:
        f = police(taille, graisse)
        if largeur(txt, f, esp) <= maxw: return f
        taille -= 2
    return police(12, graisse)


def decor(nom, w, h, cx=0.5, cy=0.5):
    im = Image.open(R / "decors" / f"{nom}.webp").convert("RGB")
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = round((im.width - w) * cx); y = round((im.height - h) * cy)
    return im.crop((x, y, x + w, y + h)).convert("RGBA")


def degrade(toile, y0, y1, a0, a1, couleur=FOND):
    """voile vertical de l'opacité a0 (en y0) à a1 (en y1)"""
    h = toile.height
    voile = Image.new("L", (1, h), 0)
    for y in range(h):
        t = 0 if y1 == y0 else min(1, max(0, (y - y0) / (y1 - y0)))
        voile.putpixel((0, y), round(255 * (a0 + (a1 - a0) * t)))
    voile = voile.resize(toile.size)
    toile.paste(Image.new("RGBA", toile.size, couleur + (255,)), (0, 0), voile)


def degrade_h(toile, x0, x1, a0, a1):
    w = toile.width
    voile = Image.new("L", (w, 1), 0)
    for x in range(w):
        t = 0 if x1 == x0 else min(1, max(0, (x - x0) / (x1 - x0)))
        voile.putpixel((x, 0), round(255 * (a0 + (a1 - a0) * t)))
    toile.paste(Image.new("RGBA", toile.size, FOND + (255,)), (0, 0), voile.resize(toile.size))


def largeur(txt, f, esp):
    return sum(f.getlength(c) for c in txt) + esp * (len(txt) - 1)


def texte(toile, xy, txt, f, couleur, esp=0, ancre="m", halo=(255, 170, 60), force=0.9):
    """texte espacé avec halo lumineux ; ancre m = centré sur x, g = aligné à gauche"""
    x, y = xy
    if ancre == "m": x -= largeur(txt, f, esp) / 2
    calque = Image.new("RGBA", toile.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(calque); cx = x
    for c in txt:
        d.text((cx, y), c, font=f, fill=couleur + (255,)); cx += f.getlength(c) + esp
    if halo:
        lueur = calque.filter(ImageFilter.GaussianBlur(max(4, f.size // 7)))
        r, g, b, a = lueur.split(); a = a.point(lambda v: int(v * force))
        toile.alpha_composite(Image.merge("RGBA", (Image.new("L", a.size, halo[0]), Image.new("L", a.size, halo[1]), Image.new("L", a.size, halo[2]), a)))
    ombre = calque.filter(ImageFilter.GaussianBlur(2)); r, g, b, a = ombre.split()
    toile.alpha_composite(Image.merge("RGBA", (Image.new("L", a.size, 0),) * 3 + (a.point(lambda v: int(v * .6)),)), (0, 3))
    toile.alpha_composite(calque)
    return x


def emblème(toile, centre, diam, halo=True):
    e = EMB.resize((diam, diam), Image.LANCZOS)
    if halo:
        g = Image.new("RGBA", toile.size, (0, 0, 0, 0))
        ImageDraw.Draw(g).ellipse((centre[0] - diam * .55, centre[1] - diam * .55, centre[0] + diam * .55, centre[1] + diam * .55), fill=(255, 190, 80, 90))
        toile.alpha_composite(g.filter(ImageFilter.GaussianBlur(diam // 6)))
    toile.alpha_composite(e, (round(centre[0] - diam / 2), round(centre[1] - diam / 2)))


def pastille(toile, centre, txt, f, w_pad=44, h_pad=20):
    tw = largeur(txt, f, 3); th = f.size
    x0, y0 = centre[0] - tw / 2 - w_pad, centre[1] - th / 2 - h_pad
    d = ImageDraw.Draw(toile)
    d.rounded_rectangle((x0, y0, x0 + tw + 2 * w_pad, y0 + th + 2 * h_pad + 6), radius=th, fill=AMBRE + (255,))
    texte(toile, (centre[0], centre[1] - th / 2 - 4), txt, f, FOND, esp=3, halo=None)


def sortir(im, dossier, nom, jpg=False):
    p = R / dossier; p.mkdir(parents=True, exist_ok=True)
    if jpg: im.convert("RGB").save(p / (nom + ".jpg"), quality=92)
    else: im.convert("RGB").save(p / (nom + ".png"), optimize=True)
    print(dossier, nom, im.size)


# ---------- Google Play ----------
GP = "play-store/graphiques"
Image.open(R / "icone-masquable-512.png").convert("RGB").save(R / GP / "icone-512.png") if (R / GP).mkdir(parents=True, exist_ok=True) is None else None

# bannière 1024×500
t = decor("cite_L", 1024, 500, cy=0.55); degrade_h(t, 120, 560, .88, .15); degrade(t, 300, 500, 0, .6)
emblème(t, (230, 250), 340)
x, mw = 430, 540
texte(t, (x, 140), "FORT ÉNIGMA", ajuste("FORT ÉNIGMA", 86, mw, 3), CREME, esp=3, ancre="g")
texte(t, (x + 4, 250), "L’APPEL DU GARDIEN", ajuste("L’APPEL DU GARDIEN", 30, mw - 8, 9, b"Regular"), AMBRE, esp=9, ancre="g", force=.5)
texte(t, (x + 4, 320), "10 mondes · 19 épreuves · un coffre à ouvrir", ajuste("10 mondes · 19 épreuves · un coffre à ouvrir", 24, mw - 8, 0, b"Regular"), (235, 224, 200), ancre="g", halo=None)
sortir(t, GP, "banniere-1024x500")

# captures téléphone 1080×1920 (cadre promo : à remplacer par de vraies captures si possible)
caps = [("cite_P", "DIX MONDES", "à explorer, du Fort aux ruelles néon"), ("bibliotheque_P", "DIX-NEUF ÉPREUVES", "énigmes, mémoire, réflexes, rythme"),
        ("laboratoire_P", "DUEL ET DÉFIS", "chronomètre en main, chaque clé compte"), ("atlantide_P", "LE GARDIEN VEILLE", "le jour change, la nuit réserve ses secrets"),
        ("cirque_P", "SANS INTERNET", "tout le jeu est dans ta poche, gratuit")]
for i, (d, titre, sous) in enumerate(caps, 1):
    t = decor(d, 1080, 1920, cy=0.5); degrade(t, 0, 520, .85, 0); degrade(t, 1250, 1920, 0, .85)
    texte(t, (540, 170), titre, police(78), CREME, esp=4)
    texte(t, (540, 285), sous, police(36, b"Regular"), (236, 226, 205), halo=None)
    emblème(t, (540, 1560), 330)
    texte(t, (540, 1760), "FORT ÉNIGMA", police(54), AMBRE, esp=8, halo=None)
    sortir(t, GP, f"capture-telephone-{i}")

# ---------- Réseaux sociaux ----------
RS = "reseaux-sociaux"
def accroche(t, y, f1=92, f2=34):
    texte(t, (t.width / 2, y), "FORT ÉNIGMA", ajuste("FORT ÉNIGMA", f1, t.width - 120, 4), CREME, esp=4)
    texte(t, (t.width / 2, y + f1 * 1.45), "L’APPEL DU GARDIEN", police(f2, b"Regular"), AMBRE, esp=10, force=.5)

# Instagram 4:5
t = decor("cite_P", 1080, 1350, cy=.4); degrade(t, 0, 400, .55, 0); degrade(t, 700, 1350, 0, .92)
emblème(t, (540, 430), 400); accroche(t, 880, 108, 38)
texte(t, (540, 1120), "10 mondes · 19 épreuves · 1 coffre", police(36, b"Regular"), (236, 226, 205), halo=None)
pastille(t, (540, 1235), "JOUER GRATUITEMENT", police(34))
sortir(t, RS, "instagram-post-1080x1350")

# carré 1:1
t = decor("laboratoire_P", 1080, 1080, cy=.62); degrade(t, 0, 1080, .45, .8)
emblème(t, (540, 400), 420); accroche(t, 700, 100, 36)
texte(t, (540, 960), "Disponible sur Android et dans ton navigateur", police(30, b"Regular"), (236, 226, 205), halo=None)
sortir(t, RS, "carre-1080x1080")

# story 9:16 (zones de sécurité 250 px en haut et en bas)
t = decor("atlantide_P", 1080, 1920, cy=.5); degrade(t, 0, 700, .7, 0); degrade(t, 900, 1920, 0, .9)
emblème(t, (540, 640), 520); accroche(t, 1030, 112, 40)
texte(t, (540, 1330), "Franchis la porte du Fort", police(44, b"Regular"), (236, 226, 205), halo=None)
pastille(t, (540, 1520), "JOUER GRATUITEMENT", police(40), 54, 24)
sortir(t, RS, "story-1080x1920")

# paysage 16:9 : X / YouTube / Facebook / LinkedIn
for nom, (w, h) in {"x-facebook-linkedin-1600x900": (1600, 900), "youtube-miniature-1280x720": (1280, 720)}.items():
    k = w / 1600
    t = decor("cite_L", w, h, cy=.5); degrade_h(t, round(w * .2), round(w * .62), .9, .12); degrade(t, round(h * .6), h, 0, .5)
    emblème(t, (round(w * .22), round(h * .5)), round(h * .62))
    mw = round(w * .5)
    texte(t, (round(w * .43), round(h * .27)), "FORT ÉNIGMA", ajuste("FORT ÉNIGMA", round(136 * k), mw, 4), CREME, esp=4, ancre="g")
    texte(t, (round(w * .435), round(h * .27 + 195 * k)), "L’APPEL DU GARDIEN", ajuste("L’APPEL DU GARDIEN", round(44 * k), mw - 8, 12, b"Regular"), AMBRE, esp=12, ancre="g", force=.5)
    texte(t, (round(w * .435), round(h * .27 + 290 * k)), "10 mondes · 19 épreuves · un coffre à ouvrir", ajuste("10 mondes · 19 épreuves · un coffre à ouvrir", round(36 * k), mw - 8, 0, b"Regular"), (236, 226, 205), ancre="g", halo=None)
    sortir(t, RS, nom)

# photo de profil / Ko-fi / Linktree 1080 carré
t = Image.new("RGBA", (1080, 1080), FOND + (255,)); emblème(t, (540, 540), 900); sortir(t, RS, "logo-carre-1080")

# carrousel « les mondes » 1080×1350
mondes = [("bibliotheque_P", "LA BIBLIOTHÈQUE"), ("laboratoire_P", "LE LABORATOIRE"), ("cirque_P", "LE CIRQUE"), ("atlantide_P", "ATLANTIDE"), ("farwest_P", "LE FAR WEST")]
for i, (d, nom) in enumerate(mondes, 1):
    t = decor(d, 1080, 1350, cy=.5); degrade(t, 0, 330, .7, 0); degrade(t, 950, 1350, 0, .88)
    texte(t, (540, 1130), nom, police(80), CREME, esp=4)
    texte(t, (540, 1250), f"MONDE {i} SUR 10 · FORT ÉNIGMA", police(28, b"Regular"), AMBRE, esp=6, halo=None)
    emblème(t, (160, 150), 150, halo=False)
    sortir(t, RS + "/carrousel-mondes", f"monde-{i}")
