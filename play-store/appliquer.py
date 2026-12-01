#!/usr/bin/env python3
"""Fort Énigma — prépare le jeu pour Google Play (à lancer une fois, à la racine du dépôt).

1. ajoute le lien « Confidentialité » à côté de « Mentions légales » dans le jeu
   (Google Play demande un lien vers la politique de confidentialité dans l'appli) ;
2. ajoute confidentialite.html au sitemap ;
3. recalcule les empreintes CSP (outils/csp.py), car index.html a changé.

Sans risque si on le relance : ne fait rien la deuxième fois.
    python3 play-store/appliquer.py
"""
import pathlib, subprocess, sys

RACINE = pathlib.Path(__file__).resolve().parent.parent
INDEX, SITEMAP = RACINE / "index.html", RACINE / "sitemap.xml"
ANCIEN = "Mentions légales</a></footer>"
LIEN = ' · <a href="https://fort-enigma.netlify.app/confidentialite.html" target="_blank" rel="noopener">Confidentialité</a>'

texte = INDEX.read_text(encoding="utf-8")
if "confidentialite.html" in texte:
    print("index.html : lien Confidentialité déjà présent.")
elif texte.count(ANCIEN) != 1:
    sys.exit("index.html : pied de page introuvable (attendu 1 occurrence, trouvé %d)." % texte.count(ANCIEN))
else:
    INDEX.write_text(texte.replace(ANCIEN, "Mentions légales</a>" + LIEN + "</footer>"), encoding="utf-8")
    print("index.html : lien Confidentialité ajouté.")
    subprocess.run([sys.executable, str(RACINE / "outils" / "csp.py")], check=True)

site = SITEMAP.read_text(encoding="utf-8")
if "confidentialite.html" not in site:
    ligne = "  <url><loc>https://fort-enigma.netlify.app/confidentialite.html</loc><changefreq>yearly</changefreq><priority>0.2</priority></url>\n"
    SITEMAP.write_text(site.replace("</urlset>", ligne + "</urlset>"), encoding="utf-8")
    print("sitemap.xml : confidentialite.html ajouté.")
