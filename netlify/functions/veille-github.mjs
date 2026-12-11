// ============================================================
// Fort Énigma -- VEILLE QUOTIDIENNE : le site en ligne = GitHub ?
// ------------------------------------------------------------
// Une fois par jour (5 h 30, heure de Paris), Netlify compare les fichiers
// servis par le Fort avec ceux de la branche main sur GitHub
// (lezardgraphique/fort-enigma), à l'octet près (empreinte SHA-256).
//
//   - Tout est identique : rien à faire, l'état est noté « à jour ».
//   - Un écart (un envoi sur GitHub qui n'a pas été publié, une
//     publication ratée, un fichier modifié à la main…) : si le dernier
//     commit de main a moins de 15 min, une publication est sans doute en
//     cours (noté « publicationEnCours », pas d'alerte) ; sinon
//       · si la variable FORT_BUILD_HOOK est définie (crochet de
//         publication Netlify), on relance la publication depuis GitHub ;
//       · dans tous les cas, l'écart est noté dans l'état du Fort
//         (/api/etat → synchro), repris par la vigie horaire, qui donne
//         l'alerte (journal « [ALERTE-FORT] » et ticket GitHub si
//         GITHUB_ALERTES_TOKEN est défini).
// Aucune clé n'est nécessaire : le dépôt est public.
//
// Durée : Netlify coupe une tâche planifiée trop longue (le 11/12/2026, les
// 3 essais de 04:30 UTC ont été coupés à 15 s, sans rien enregistrer). Le
// contrôle tient donc en ~12 s au plus (lecture des fichiers bornée à 8 s,
// dernier commit à 4 s, plus d'attente de 90 s). La tâche note d'abord
// « synchro-tentative » : si elle est coupée avant la fin, la vigie horaire
// le voit et donne l'alerte (problème « synchro-veille »).
// ============================================================
import { magasin } from "../lib/vigie.mjs";

export const config = { schedule: "30 4 * * *" };   // 04:30 UTC = 5 h 30 à Paris (6 h 30 l'été)

export const FICHIERS = ["index.html", "sw.js", "version.json", "robots.txt", "sitemap.xml", "mentions-legales.html"];
const DEPOT = "lezardgraphique/fort-enigma";

function env(k) { try { return Netlify.env.get(k); } catch (e) { return process.env[k]; } }

async function empreinte(buf) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const DELAI_LECTURE = 8000, DELAI_COMMIT = 4000, PUBLICATION_RECENTE = 15 * 6e4;

async function lire(url, f = fetch, ms = DELAI_LECTURE) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await f(url, { signal: c.signal, headers: { "user-agent": "Fort-Enigma-Veille", "cache-control": "no-cache" } });
    if (r.status !== 200) return { statut: r.status };
    return { statut: 200, h: await empreinte(await r.arrayBuffer()) };
  } catch (e) { return { statut: 0 }; }
  finally { clearTimeout(t); }
}

// dernier commit de main (pour lire les fichiers à ce commit précis, sans cache) ; repli : « main »
export async function commitMain(f = fetch, ms = DELAI_COMMIT) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await f("https://api.github.com/repos/" + DEPOT + "/commits/main", { signal: c.signal, headers: { accept: "application/vnd.github+json", "user-agent": "Fort-Enigma-Veille" } });
    if (r.status === 200) { const j = await r.json(); if (j && /^[0-9a-f]{40}$/.test(j.sha)) return { sha: j.sha, titre: String((j.commit && j.commit.message) || "").split("\n")[0].slice(0, 120), date: j.commit && j.commit.committer && j.commit.committer.date || null }; }
  } catch (e) {}
  finally { clearTimeout(t); }
  return { sha: "main", titre: null, date: null };
}

export async function comparer({ base, f = fetch, maintenant = Date.now() }) {
  const commit = await commitMain(f);
  const res = await Promise.all(FICHIERS.map(async (nom) => {
    const [enLigne, github] = await Promise.all([
      lire(base + "/" + nom + "?veille=" + maintenant, f),
      lire("https://raw.githubusercontent.com/" + DEPOT + "/" + commit.sha + "/" + nom, f),
    ]);
    let etat = "identique";
    if (github.statut !== 200) etat = "github-illisible";
    else if (enLigne.statut !== 200) etat = "absent-en-ligne";
    else if (enLigne.h !== github.h) etat = "different";
    return { nom, etat };
  }));
  const ecarts = res.filter((x) => x.etat === "different" || x.etat === "absent-en-ligne");
  const illisibles = res.filter((x) => x.etat === "github-illisible");
  const dateCommit = commit.date ? Date.parse(commit.date) : NaN;
  const ok = ecarts.length === 0 && illisibles.length < FICHIERS.length;
  return {
    verifie: maintenant,
    commit: commit.sha === "main" ? null : commit.sha.slice(0, 7),
    commitTitre: commit.titre,
    ok,
    // écart juste après un envoi sur main : la publication Netlify est sans doute en cours
    publicationEnCours: !ok && ecarts.length > 0 && Number.isFinite(dateCommit) && maintenant - dateCommit >= 0 && maintenant - dateCommit < PUBLICATION_RECENTE,
    controleImpossible: illisibles.length === FICHIERS.length,
    ecarts: ecarts.map((x) => x.nom + (x.etat === "absent-en-ligne" ? " (absent en ligne)" : "")),
  };
}

export async function relancerPublication(hook, f = fetch) {
  if (!hook || !/^https:\/\/api\.netlify\.com\/build_hooks\/[A-Za-z0-9]+$/.test(hook)) return null;
  try { const r = await f(hook + "?trigger_title=" + encodeURIComponent("Veille quotidienne : resynchronisation avec GitHub"), { method: "POST" }); return r.status; }
  catch (e) { return 0; }
}

export default async () => {
  const t = Date.now();
  try {
    const store = await magasin("vigie");
    await store.setJSON("synchro-tentative", { debut: t }).catch(() => {});   // si la tâche est coupée, la vigie le verra
    const base = (env("URL") || "https://fort-enigma.netlify.app").replace(/\/$/, "");
    const r = await comparer({ base, maintenant: t });
    r.relance = null;
    if (r.publicationEnCours) console.log("[FORT-SYNCHRO] Écart (" + r.ecarts.join(", ") + ") juste après un envoi sur main (commit " + (r.commit || "main") + ") : publication sans doute en cours, pas d'alerte.");
    else if (!r.ok && !r.controleImpossible) {
      const statut = await relancerPublication(env("FORT_BUILD_HOOK"));
      r.relance = statut == null ? "aucun crochet de publication (FORT_BUILD_HOOK)" : statut >= 200 && statut < 300 ? "publication relancée depuis GitHub" : "échec de la relance (statut " + statut + ")";
      console.error("[ALERTE-FORT] ATTENTION synchro-github — le site en ligne diffère de GitHub (" + r.ecarts.join(", ") + ") ; " + r.relance + ".");
    } else if (r.controleImpossible) console.error("[ALERTE-FORT] ATTENTION synchro-github — GitHub illisible, contrôle impossible aujourd'hui.");
    else console.log("[FORT-SYNCHRO] Site en ligne identique à GitHub (commit " + (r.commit || "main") + ").");
    await store.setJSON("synchro", r);
    return new Response("ok");
  } catch (e) {
    console.error("[ALERTE-FORT] PANNE veille-github — la veille quotidienne a échoué :", e && e.message);
    return new Response("erreur", { status: 500 });
  }
};
