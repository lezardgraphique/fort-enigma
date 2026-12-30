// Fort Énigma — dernier post Instagram pour les panneaux de la place.
// Deux fonctions Netlify (une fonction planifiée ne peut pas être appelée par une URL) :
//   instagram.mjs (ce fichier, point d'accès) et instagram-maj.mjs (planifiée, toutes les heures), avec l'API Instagram (connexion Instagram) :
//   GET /.netlify/functions/instagram          → { image, compte, legende, quand, lien }
//   GET /.netlify/functions/instagram?image=1  → la photo elle-même (même origine : la CSP du jeu l'accepte)
// Toutes les heures, la fonction va chercher le dernier post et le garde dans Netlify Blobs :
// le jeu ne parle jamais directement à Instagram et le jeton ne quitte pas Netlify.
//
// Variable d'environnement à créer par le propriétaire dans Netlify (jamais dans le dépôt) :
//   INSTAGRAM_TOKEN : jeton d'un compte Instagram professionnel (créateur ou entreprise),
//                     soit de la connexion Instagram (60 jours, prolongé chaque semaine),
//                     soit de la connexion unifiée Meta (utilisateur système, sans expiration).
import { getStore } from "@netlify/blobs";
// L'application installée appelle ce service depuis sa propre origine
// (https://localhost, capacitor://localhost…) : sans ces en-têtes, le navigateur
// bloque la réponse, le panneau reste vide et le Gardien signale un service
// injoignable à chaque tentative.
import { preflight, avecCors } from "../lib/vigie.mjs";

const API_IG = "https://graph.instagram.com";
const API_FB = "https://graph.facebook.com/v21.0";
// Identifiant (public, non secret) du compte Instagram professionnel @thomas_lzg,
// tel que l'affiche le tableau de bord Meta ; INSTAGRAM_USER_ID peut le remplacer.
const COMPTE_IG = process.env.INSTAGRAM_USER_ID || "17841400231533190";

function depuis(ts) {
  const j = Math.floor((Date.now() - Date.parse(ts)) / 86400000);
  return j <= 0 ? "aujourd’hui" : j === 1 ? "hier" : `il y a ${j} jours`;
}

// Deux sortes de jeton existent selon l'application Meta :
//  - connexion Instagram (jeton « IG… », 60 jours) : API graph.instagram.com, prolongé chaque semaine ;
//  - connexion unifiée / Facebook Login for Business (jeton « EAA… », utilisateur système, sans
//    expiration) : API Facebook Graph, sur l'identifiant du compte Instagram.
function sorte(jeton) { return /^EAA/.test(jeton) ? "facebook" : "instagram"; }

// Message d'erreur d'Instagram ou de Meta, sans jamais reprendre le jeton.
async function motif(r) {
  try { const j = await r.json(); return `${r.status} ${j?.error?.type || ""} ${j?.error?.code || ""} ${j?.error?.message || ""}`.trim(); }
  catch (e) { return String(r.status); }
}

async function rafraichir(store) {
  const memo = await store.get("jeton", { type: "json" });
  const env = process.env.INSTAGRAM_TOKEN;
  // un jeton changé dans Netlify prend le pas sur celui gardé en mémoire
  let jeton = memo?.valeur && memo?.source === env ? memo.valeur : env;
  if (!jeton) throw new Error("INSTAGRAM_TOKEN manquant");
  if (sorte(jeton) === "instagram" && (!memo || memo.source !== env || Date.now() - memo.le > 7 * 86400000)) {
    const r = await fetch(`${API_IG}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(jeton)}`);
    if (r.ok) { jeton = (await r.json()).access_token; await store.setJSON("jeton", { valeur: jeton, le: Date.now(), source: env }); }
    else console.log("Instagram : prolongation du jeton refusée (" + (await motif(r)) + ")");
  }
  return jeton;
}

export async function mettreAJour(store) {
  const jeton = await rafraichir(store);
  const fb = sorte(jeton) === "facebook";
  const base = fb ? `${API_FB}/${COMPTE_IG}` : `${API_IG}/me`;
  const champs = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,username";
  const r = await fetch(`${base}/media?fields=${champs}&limit=5&access_token=${encodeURIComponent(jeton)}`);
  if (!r.ok) throw new Error(`Instagram ${fb ? "(API Facebook)" : "(API Instagram)"} : ${await motif(r)}`);
  const liste = (await r.json()).data || [];
  // le dernier post qui a une image (pour une vidéo : sa miniature)
  const post = liste.find((m) => m.media_url || m.thumbnail_url);
  if (!post) { console.log(`Instagram : ${liste.length} publication(s) reçue(s), aucune avec image`); return; }
  const src = post.media_type === "VIDEO" ? post.thumbnail_url : post.media_url;
  const img = await fetch(src);
  if (!img.ok) { console.log(`Instagram : image du post inaccessible (${img.status})`); return; }
  await store.set("image", new Uint8Array(await img.arrayBuffer()), { metadata: { type: img.headers.get("content-type") || "image/jpeg" } });
  // Photo de profil, pour la vignette du panneau. Son URL expire côté Instagram :
  // on garde l'image elle-même, comme pour le post. Un échec ici ne doit pas
  // empêcher l'enregistrement du post : le panneau sait se passer de l'avatar.
  let compte = post.username || "";
  try {
    const rp = await fetch(`${base}?fields=username,profile_picture_url&access_token=${encodeURIComponent(jeton)}`);
    if (rp.ok) {
      const prof = await rp.json();
      compte = compte || prof.username || "";
      if (prof.profile_picture_url) {
        const av = await fetch(prof.profile_picture_url);
        if (av.ok) {
          await store.set("avatar", new Uint8Array(await av.arrayBuffer()), {
            metadata: { type: av.headers.get("content-type") || "image/jpeg" },
          });
        }
      }
    }
  } catch (e) {}

  await store.setJSON("post", {
    compte,
    legende: (post.caption || "").slice(0, 300),
    date: post.timestamp,
    lien: post.permalink,
    v: post.id,
  });
  console.log(`Instagram : post ${post.media_type || ""} du ${String(post.timestamp).slice(0, 10)} enregistré`);
}

export default async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  return avecCors(req, await servir(req));
};

async function servir(req) {
  const store = getStore("instagram");
  const url = new URL(req.url);
  if (url.searchParams.has("image") || url.searchParams.has("avatar")) {
    const cle = url.searchParams.has("avatar") ? "avatar" : "image";
    const b = await store.getWithMetadata(cle, { type: "arrayBuffer" });
    if (!b) return new Response("", { status: 404 });
    return new Response(b.data, { headers: { "content-type": b.metadata.type, "cache-control": "public, max-age=3600" } });
  }
  const p = await store.get("post", { type: "json" });
  // aucun post encore récupéré : réponse vide (et non 404), pour ne pas compter comme une ressource en erreur
  if (!p) return Response.json({}, { headers: { "cache-control": "public, max-age=600" } });
  return Response.json(
    {
      image: `/.netlify/functions/instagram?image=${encodeURIComponent(p.v)}`,
      avatar: `/.netlify/functions/instagram?avatar=${encodeURIComponent(p.v)}`,
      compte: p.compte,
      legende: p.legende,
      quand: depuis(p.date),
      lien: /^https:\/\/www\.instagram\.com\//.test(p.lien) ? p.lien : "",
    },
    { headers: { "cache-control": "public, max-age=600" } },
  );
}
