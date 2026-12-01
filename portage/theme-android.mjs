// Fort Énigma — supprime l'éclair blanc au lancement (à lancer après « npx cap add android »).
//
// Capacitor génère un thème dont la fenêtre n'a pas de fond (android:background @null).
// Entre la disparition de l'écran de démarrage et le premier affichage de la WebView,
// Android montre donc la fenêtre vide, en blanc : d'où le flash sur fond sombre du jeu.
//
// Ce script donne à la fenêtre le fond du jeu (#0F121A), avant et après le démarrage,
// pour que la transition se fasse d'un sombre à l'autre, sans rupture.
// styles.xml est régénéré à chaque « cap add android » : ce script doit être rejoué.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FOND = "#FF0F121A"; // fond du jeu, opaque
const ici = dirname(fileURLToPath(import.meta.url));
const fichier = join(ici, "android", "app", "src", "main", "res", "values", "styles.xml");

if (!existsSync(fichier)) {
  console.error(`styles.xml introuvable (${fichier}) : lancez d'abord npx cap add android.`);
  process.exit(1);
}
let xml = readFileSync(fichier, "utf8");
if (xml.includes("android:windowBackground")) {
  console.log("fond de fenêtre : déjà appliqué.");
  process.exit(0);
}

// 1. Thème du jeu : remplacer le fond vide par le fond sombre.
const vide = '<item name="android:background">@null</item>';
if (!xml.includes(vide)) {
  console.error("styles.xml inattendu : le fond @null du thème principal est introuvable.");
  process.exit(1);
}
// Les barres d'état et de navigation suivent sinon le mode clair du système
// (thème parent DayNight) et s'affichent en blanc, illisibles sur un jeu sombre.
// MainActivity les reteinte ensuite selon l'heure ; ces valeurs couvrent le lancement.
xml = xml.replace(
  vide,
  [
    `<item name="android:windowBackground">${FOND}</item>`,
    `<item name="android:colorBackground">${FOND}</item>`,
    `<item name="android:statusBarColor">${FOND}</item>`,
    `<item name="android:navigationBarColor">${FOND}</item>`,
    `<item name="android:windowLightStatusBar">false</item>`,
    `<item name="android:windowLightNavigationBar">false</item>`,
    `<item name="android:enforceStatusBarContrast">false</item>`,
    `<item name="android:enforceNavigationBarContrast">false</item>`
  ].join("\n        ")
);

// 2. Écran de démarrage : fond sombre aussi sur Android 12+, qui ignore android:background.
const lancement = '<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">';
if (!xml.includes(lancement)) {
  console.error("styles.xml inattendu : le thème de lancement est introuvable.");
  process.exit(1);
}
xml = xml.replace(
  lancement,
  `${lancement}\n        <item name="android:windowSplashScreenBackground">${FOND}</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>`
);

writeFileSync(fichier, xml);
console.log("fond de fenêtre : styles.xml mis à jour (plus d'éclair blanc au lancement).");
