#!/usr/bin/env python3
"""Fort Énigma — icônes et écran de lancement Android à partir de icone-512.png.

À lancer depuis portage/, après « npx cap add android » (sinon l'appli garde l'icône Capacitor).
Produit : icône adaptative (fond #0f121a + emblème), icône classique carrée et ronde,
et l'écran de lancement (fond sombre + emblème) à toutes les tailles déjà présentes.
"""
import pathlib
from PIL import Image, ImageDraw

ICI = pathlib.Path(__file__).resolve().parent
RES = ICI / "android" / "app" / "src" / "main" / "res"
FOND = (15, 18, 26, 255)  # #0f121a, comme le manifeste du jeu
emb = Image.open(ICI.parent / "icone-512.png").convert("RGBA")


def poser(toile, ratio):
    """colle l'emblème centré, à `ratio` de la plus petite dimension de la toile"""
    d = max(1, round(min(toile.size) * ratio))
    e = emb.resize((d, d), Image.LANCZOS)
    toile.alpha_composite(e, ((toile.width - d) // 2, (toile.height - d) // 2))
    return toile


classique = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
adaptatif = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
for dens, t in classique.items():
    dossier = RES / f"mipmap-{dens}"
    dossier.mkdir(parents=True, exist_ok=True)
    # classique carré arrondi (Android 7.x)
    carre = Image.new("RGBA", (t, t), (0, 0, 0, 0))
    masque = Image.new("L", (t, t), 0)
    ImageDraw.Draw(masque).rounded_rectangle((0, 0, t - 1, t - 1), radius=t // 5, fill=255)
    fond = Image.new("RGBA", (t, t), FOND)
    carre.paste(fond, (0, 0), masque)
    poser(carre, 0.88).save(dossier / "ic_launcher.png")
    # classique rond : l'emblème est déjà un disque
    poser(Image.new("RGBA", (t, t), (0, 0, 0, 0)), 1.0).save(dossier / "ic_launcher_round.png")
    # premier plan de l'icône adaptative : zone sûre = 66 dp sur 108 dp (≈ 61 %)
    poser(Image.new("RGBA", (adaptatif[dens],) * 2, (0, 0, 0, 0)), 0.60).save(dossier / "ic_launcher_foreground.png")

(RES / "values" / "ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0F121A</color>\n</resources>\n',
    encoding="utf-8")

n = 0
for p in RES.glob("drawable*/splash.png"):
    taille = Image.open(p).size
    poser(Image.new("RGBA", taille, FOND), 0.30).convert("RGB").save(p)
    n += 1
print(f"icônes Android générées ({len(classique)} densités), écran de lancement : {n} fichiers.")
