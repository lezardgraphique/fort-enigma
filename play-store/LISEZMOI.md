# Fort Énigma → Google Play : mode d'emploi

## Ce que contient ce dossier
| Fichier | À quoi il sert | Où le mettre dans le dépôt |
|---|---|---|
| `.github/workflows/play-store.yml` | construit et signe le `.aab` à envoyer à Google | `.github/workflows/` |
| `portage/icones-android.py` | vraie icône du Fort + écran de lancement (l'APK actuel garde l'icône Capacitor par défaut) | `portage/` |
| `portage/mode-play.mjs` | masque les liens « Offre-moi un café » dans la version Android | `portage/` |
| `confidentialite.html` | politique de confidentialité exigée par Google (URL publique) | racine |
| `play-store/appliquer.py` | ajoute le lien « Confidentialité » dans le jeu, met à jour sitemap et empreintes CSP | `play-store/` |
| `play-store/fiche-fr.md` | textes de la fiche Play | |
| `play-store/formulaires-console.md` | réponses suggérées (Data safety, classification…) | |
| `play-store/graphiques/` | icône 512, bannière 1024×500, 5 captures 1080×1920 | à téléverser dans la console |
| `outils/generer-visuels.py` | régénère tous les visuels (Play + réseaux) | `outils/` |

## Étapes
1. **Copie** ces fichiers dans le dépôt (mêmes chemins), puis, à la racine : `python3 play-store/appliquer.py`.
   Il ajoute le lien Confidentialité dans `index.html` et recalcule les empreintes CSP (`outils/csp.py --verifier` doit répondre « à jour »). Commit + push : Netlify publie `confidentialite.html`.
2. **Crée la clé de signature** (une seule fois, à conserver précieusement, hors du dépôt) :
   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias fort-enigma -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 upload.jks     # (macOS : base64 -i upload.jks)
   ```
3. **Secrets GitHub** (Settings → Secrets and variables → Actions) : `ANDROID_KEYSTORE_BASE64` (sortie du base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`fort-enigma`), `ANDROID_KEY_PASSWORD`.
4. **Actions → « Google Play (AAB signé) » → Run workflow**. Récupère `fort-enigma-play.aab` dans Artifacts. À chaque nouvel envoi, le `versionCode` doit augmenter (le numéro d'exécution s'en charge).
5. **Play Console** : crée l'appli, active *Play App Signing*, remplis la fiche (`fiche-fr.md`), téléverse `graphiques/`, remplis les formulaires (`formulaires-console.md`), puis envoie l'`.aab` en test interne/fermé avant la production.

## Points d'attention
- **Je n'ai pas pu compiler l'AAB ici** (le SDK Android n'est pas accessible depuis mon environnement) : le workflow est à lancer chez toi. J'ai en revanche généré le projet Capacitor et vérifié que icônes, écran de lancement, mode Play, numéro de version et CSP s'appliquent correctement.
- **Captures d'écran** : celles fournies sont des visuels promotionnels faits avec les décors du jeu. Google préfère des captures réelles : prends-en 4 à 8 sur un téléphone avec l'APK et remplace-les.
- Le champ `applicationId` est `paris.lzg.fortenigma` (défini dans `portage/capacitor.config.json`, et repris dans `portage/src-tauri/tauri.conf.json`, `portage/installer-widget.mjs` et le paquet Java du widget sous `portage/widget-android/java/paris/lzg/fortenigma/`). Il devient **définitif** dès la première publication sur Google Play : ne le change plus après.
