// Fort Énigma — prépare le dossier www/ embarqué dans les applications.
// Le jeu est le même fichier que sur le site : on copie index.html, ses décors,
// ses icônes et version.json. (Pas de service worker : l'application a déjà
// tous ses fichiers sur l'appareil.)
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ici = dirname(fileURLToPath(import.meta.url));
const racine = join(ici, "..");
const www = join(ici, "www");
rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });

// tous les fichiers du jeu à la racine (pages, images, icônes…) : liste automatique, pour qu'aucun
// nouveau fichier (logo, emblème…) ne manque dans les applications
// y compris les styles et scripts chargés par index.html (relief-3d.css, decor-moteur.js, salle-3d.js) ;
// sw.js reste exclu : l'application a déjà tout sur l'appareil
const fichiers = readdirSync(racine).filter((f) => (/\.(html|css|js|png|jpe?g|webp|ico|svg|webmanifest)$/i.test(f) && f !== "sw.js") || f === "version.json");
for (const f of fichiers) if (existsSync(join(racine, f))) cpSync(join(racine, f), join(www, f));
cpSync(join(racine, "decors"), join(www, "decors"), { recursive: true });
if (existsSync(join(racine, "pubs"))) cpSync(join(racine, "pubs"), join(www, "pubs"), { recursive: true });

// garde-fou : tout fichier local appelé par index.html doit être embarqué
{
  const page = readFileSync(join(racine, "index.html"), "utf8");
  const appeles = new Set([...page.matchAll(/(?:\.src\s*=\s*|<(?:link|script)\b[^>]*?\b(?:href|src)=)["']([\w.-]+\.(?:css|js))["']/g)].map((m) => m[1]));
  const manquants = [...appeles].filter((f) => f !== "sw.js" && !existsSync(join(www, f)));
  if (manquants.length) { console.error("fichiers du jeu manquants dans www/ :", manquants.join(", ")); process.exit(1); }
  console.log("styles et scripts embarqués :", [...appeles].join(", "));
}

// la version de l'application suit celle du jeu : 1.<mois depuis 2026>.<jour×100+heure>
try {
  const v = JSON.parse(readFileSync(join(racine, "version.json"), "utf8")).version || "";
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (m) {
    // compatible avec les installateurs Windows (MSI : 255.255.65535 au plus)
    const version = `1.${(+m[1] - 2026) * 12 + +m[2]}.${+m[3] * 100 + +m[4]}`;
    const conf = join(ici, "src-tauri", "tauri.conf.json");
    const c = JSON.parse(readFileSync(conf, "utf8")); c.version = version; writeFileSync(conf, JSON.stringify(c, null, 2) + "\n");
    console.log("version de l'application :", version);
  }
} catch (e) { console.warn("version non mise à jour :", e.message); }
console.log("www/ prêt :", fichiers.length, "fichiers + decors/");
