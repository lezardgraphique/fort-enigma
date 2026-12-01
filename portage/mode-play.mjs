// Fort Énigma — réglages propres à la version Google Play (à lancer après preparer.mjs).
// Masque les liens « Offre-moi un café » (Ko-fi) dans l'application : Google Play n'aime pas
// qu'une appli renvoie vers un paiement extérieur. Le site et les versions PC ne changent pas.
// Seul du CSS est ajouté : aucun script modifié, donc la CSP (empreintes) reste valable.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const page = join(dirname(fileURLToPath(import.meta.url)), "www", "index.html");
let html = readFileSync(page, "utf8");
if (html.includes("data-mode-play")) { console.log("mode Play déjà appliqué."); process.exit(0); }
if (!html.includes("</head>")) { console.error("index.html : </head> introuvable"); process.exit(1); }
html = html.replace("</head>", '<style data-mode-play>.soutien-jeu{display:none!important}</style></head>');
writeFileSync(page, html);
console.log("mode Play : liens de pourboire masqués dans l'application.");
