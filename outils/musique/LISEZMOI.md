# Bande-son du Fort (v4)

Cinq morceaux originaux écrits note par note dans `composer.mjs`, rendus avec la banque de sons
**GeneralUser GS** (S. Christian Collins — libre pour toute création musicale, y compris commerciale),
par le synthétiseur hors ligne `spessasynth_core`.

```
git clone --depth 1 https://github.com/mrbumpy409/GeneralUser-GS.git gugs
npm i spessasynth_core@4.4.16
node composer.mjs      # midi/*.mid (chaque morceau joué 3 fois) + midi/infos.json
node rendre.mjs        # wav/*.wav : la 2ᵉ reprise ± 0,4 s (réverbération déjà installée)
python3 finir.py       # fondu de jonction, mastering, grain lo-fi, marges d'1 s, MP3 112 kb/s
```

`sortie/boucles.json` donne les points de boucle (début, fin) recopiés dans `PISTES` (calque `fort-musique`).
Changer un morceau : renommer le fichier (`marche-2.mp3`…), car le service worker le garde en cache.
