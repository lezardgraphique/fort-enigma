/* Fort Énigma — moteur de décor (PixiJS v8).
 *
 * Remplace l'ancienne toile WebGL « p25 ». Le décor HD que FortFond pose en CSS
 * sur .ff-couche est redessiné par PixiJS, dans une toile glissée DANS la couche
 * visible, sous ses enfants HTML (grande roue, sapin, étals…), qui restent
 * cliquables. Au-dessus du décor :
 *   - décor FIXE (v110) : ni caméra, ni parallaxe. Manèges, sapin, panneau et
 *     étals sont posés sur l'image peinte ; si elle bouge, ils glissent
 *   - lumières qui vacillent : carte des lumières (decors/lumieres/), ajoutée
 *     dans le même shader
 *   - deux nappes de brume et des particules (lucioles, poussières) en sprites
 *   - la crypte (et la prison, le tombeau) est rendue en vraie 3D par
 *     salle-3d.js (Three.js), chargé seulement quand on y entre.
 * Rien n'est redessiné quand rien ne bouge ; 30 images/s au plus.
 * Garde-fou : sous ~36 images/s pendant 3 s, le moteur s'éteint pour la session
 * et le décor CSS d'origine reprend sa place. Coupé aussi en mode économe et si
 * les animations sont réduites dans le système.
 */
import { Application, Sprite, Texture, Container, Mesh, Geometry, Shader, Particle, ParticleContainer } from 'pixi.js';
import 'pixi.js/unsafe-eval';

const D = document, W = window, H = D.documentElement;

/* ---------- la carte graphique de l'appareil ----------
 * Une sonde, une fois par session : un petit contexte WebGL jetable pour savoir
 *   - si le rendu passe par un vrai GPU (failIfMajorPerformanceCaveat) ;
 *   - quel GPU c'est (WEBGL_debug_renderer_info, quand le navigateur le donne) ;
 *   - la taille de texture maximale (un décor HD fait 2048 px).
 * Rendu logiciel (SwiftShader, llvmpipe, « Basic Render Driver »…) ou textures
 * trop petites : décor CSS d'origine, le CPU ne calcule rien. GPU d'entrée de
 * gamme connu : niveau économe d'office. Puissant : on peut viser 60 images/s.
 * Ce que la mesure de fluidité apprend est retenu pour ce GPU (localStorage),
 * pour ne pas repasser par des saccades à chaque visite. */
const LOGICIEL = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen|virtualbox|vmware/i;
const MODESTE = /mali-(4\d\d|t[67]\d\d|g31|g51|g52)|adreno[^0-9]*(3\d\d|4\d\d|50\d|51\d|60\d)|powervr|sgx|videocore|intel\(r\) (hd|gma)|intel hd graphics( [2-5]\d{2,3})?$|gma |uhd graphics 6\d\d|tegra|vivante/i;
const PUISSANT = /rtx|gtx 1[0-9]{3}|gtx 9[6-9]0|radeon (rx|pro)|apple m[1-9]|adreno[^0-9]*(7\d\d|8\d\d)|mali-g7\d|immortalis|arc a\d/i;
function sonderGPU() {
  let r = null;
  try { r = JSON.parse(sessionStorage.getItem('decor-gpu') || 'null'); } catch (e) {}
  if (r) return r;
  r = { ok: false, logiciel: false, nom: '', tex: 0, palier: 1 };
  try {
    const c = D.createElement('canvas'); c.width = c.height = 4;
    const opts = { failIfMajorPerformanceCaveat: true, powerPreference: 'low-power', antialias: false, depth: false, stencil: false };
    let gl = c.getContext('webgl2', opts) || c.getContext('webgl', opts);
    if (!gl) {                                    // pas de vrai GPU : on regarde s'il y a au moins du logiciel
      const g2 = c.getContext('webgl2') || c.getContext('webgl');
      r.logiciel = !!g2; gl = g2;
    }
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      r.nom = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '').slice(0, 120);
      r.tex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      if (LOGICIEL.test(r.nom)) r.logiciel = true;
      r.ok = !r.logiciel && r.tex >= 2048;
      r.palier = !r.ok ? 3 : MODESTE.test(r.nom) ? 2 : PUISSANT.test(r.nom) ? 0 : 1;
      const perdre = gl.getExtension('WEBGL_lose_context'); if (perdre) perdre.loseContext();   // on rend la place tout de suite
    } else r.palier = 3;
  } catch (e) { r.palier = 3; }
  try { sessionStorage.setItem('decor-gpu', JSON.stringify(r)); } catch (e) {}
  return r;
}
const GPU = sonderGPU();
const CLE_GPU = 'decor-niveau:' + (GPU.nom || 'inconnu').replace(/\s+/g, ' ').slice(0, 80);
function niveauRetenu() { try { const v = parseInt(localStorage.getItem(CLE_GPU), 10); return isNaN(v) ? 0 : Math.min(3, Math.max(0, v)); } catch (e) { return 0; } }
const MOTIF = /decors\/([a-z0-9_]+_[LP])\.webp/;
const souris = W.matchMedia && W.matchMedia('(hover: hover) and (pointer: fine)').matches;
const mq = W.matchMedia ? W.matchMedia('(prefers-reduced-motion: reduce)') : null;
let tropLent = false;
try { tropLent = sessionStorage.getItem('decor-off') === '1'; } catch (e) {}

/* ---------- batterie ----------
 * Sur batterie (pas en charge) et sous 20 % : le décor animé se met en veille, le décor peint
 * reste affiché. Il revient dès que l'appareil est branché ou rechargé (v116). */
let batterieFaible = false;
try {
  if (navigator.getBattery) navigator.getBattery().then((b) => {
    const maj = () => { const avant = batterieFaible; batterieFaible = !b.charging && b.level <= 0.2; if (avant !== batterieFaible) { try { demarrer(); } catch (e) {} } };
    maj(); b.addEventListener('levelchange', maj); b.addEventListener('chargingchange', maj);
  }).catch(() => {});
} catch (e) {}
// écrans entièrement recouverts par leur propre illustration (l'introduction) : inutile de dessiner dessous
function ecranCouvert() { const s = D.body && D.body.getAttribute('data-screen'); return s === 'intro'; }
/* ---------- au repos ----------
 * Sans geste du joueur depuis 45 s, le décor ralentit à 15 images/s (la brume et les lucioles
 * bougent lentement : la différence ne se voit pas, la carte graphique se repose). */
let dernierGeste = performance.now();
['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach((ev) => W.addEventListener(ev, () => { dernierGeste = performance.now(); }, { passive: true, capture: true }));
function auRepos(t) { return t - dernierGeste > 45000; }

function econome() {
  // téléphone ou tablette à GPU modeste (PowerVR du Moto g56, petits Mali/Adreno…) : le décor peint
  // suffit ; la toile WebGL et ses textures prendraient la mémoire des calques de l'interface (v97)
  if (!souris && GPU.palier >= 2 && !W.__decorSansGardeFou) return true;
  return tropLent || batterieFaible || niveauVoulu() >= 3 || (GPU.palier >= 3 && !W.__decorSansGardeFou) || (mq && mq.matches) || /(^|\s)(ios-ancien|ios-allege|fp-calme)(\s|$)/.test(H.className);
}
function nuitOuSoir(nom) {
  return /nuit|soir|nocturne|crypte|pirate|manoir|neon|bibliotheque|laboratoire/.test(nom);
}

/* ---------- textures générées (aucun fichier à télécharger) ---------- */
function texRonde(taille, coeur) {
  const c = D.createElement('canvas'); c.width = c.height = taille;
  const g = c.getContext('2d'), r = taille / 2, d = g.createRadialGradient(r, r, 0, r, r, r);
  d.addColorStop(0, coeur); d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, taille, taille);
  return Texture.from(c);
}
function texBrume() {
  const c = D.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 49, y = 128 + Math.sin(i * 1.7) * 14, r = 60 + (i % 3) * 18;   // tout reste loin des bords : aucune arête visible
    const d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, 'rgba(255,255,255,.22)'); d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d; g.fillRect(0, 0, 512, 256);
  }
  return Texture.from(c);
}

/* ---------- état ---------- */
let app = null, scene, decor, shader, noir, brumes = [], particules;
let couche = null, actuel = '', demande = '', pret = false, enMarche = false, perdu = false;
let cam = { x: 0, y: 0 }, cible = { x: 0, y: 0 }, dernierMouvement = 0, t0 = 0, image = 0;
let texturesActuelles = [], aLumieres = false, imgL = 1, imgH = 1;
let mode3d = false;                               // la crypte est rendue en vraie 3D (salle-3d.js)
const SALLES_3D = /^crypte_/;                     // décors remplacés par une salle 3D
function salle3dPermise() { return !W.__decorSans3D && Q.salle3d; }

function chargerSalle3D() {
  if (W.Salle3D) return Promise.resolve(W.Salle3D);
  return new Promise((ok, ko) => {
    const s = D.createElement('script'); s.src = 'salle-3d.js'; s.async = true;
    s.onload = () => (W.Salle3D ? ok(W.Salle3D) : ko(new Error('salle 3D absente')));
    s.onerror = ko; D.body.appendChild(s);
  });
}
function quitter3D() {
  if (mode3d && W.Salle3D) W.Salle3D.demonter();
  mode3d = false;
}

/* ---------- qualité adaptée à la carte graphique ----------
 * Le niveau suit le palier du moteur du jeu (FortEngine, attribut
 * data-fx-tier : 0 plein, 1 équilibré, 2 économe, 3 minimal) et la mesure
 * propre au décor : s'il manque des images, on descend d'un niveau ; si tout
 * est fluide longtemps, on tente de remonter (deux fois au plus par session).
 * (décor peint : 30 images/s au plus, il ne porte que lueurs, brume et lucioles ;
 * les 60 images/s sont réservées à la salle 3D, où la caméra bouge)
 *   0 haute     : 60 images/s, définition jusqu'à ×1,5, ombres dans la salle 3D
 *   1 équilibrée: 30 images/s, définition ×1,25 (PC) ou ×1 (mobile), 60 % des lucioles
 *   2 économe   : 30 images/s, définition ×0,75, sans lucioles ni brume, sans 3D
 *   3 coupé     : décor CSS d'origine */
const NIVEAUX = [
  { ips: 60, res: souris ? 1.5 : 1.25, part: 1, brume: true, salle3d: true, ombres: true },
  { ips: 30, res: souris ? 1.25 : 1, part: 0.6, brume: true, salle3d: true, ombres: false },
  { ips: 30, res: 0.75, part: 0, brume: false, salle3d: false, ombres: false },
];
let niveauMesure = 0, remontees = 0;
try { niveauMesure = +(sessionStorage.getItem('decor-niveau') || 0) || 0; } catch (e) {}
niveauMesure = Math.max(niveauMesure, niveauRetenu());          // ce que ce GPU a déjà montré
function plancherGPU() { return W.__decorSansGardeFou ? 0 : Math.min(GPU.palier, 2); }
function tierJeu() { const v = parseInt(H.getAttribute('data-fx-tier'), 10); return isNaN(v) ? 1 : v; }
function niveauVoulu() {
  // un GPU puissant (sur PC) autorise le niveau haut même si le jeu est « équilibré » ; sinon on suit le jeu
  const jeu = GPU.palier === 0 && souris && tierJeu() === 1 ? 0 : tierJeu();   // sur téléphone, on ménage la batterie
  return Math.min(3, Math.max(niveauMesure, jeu, plancherGPU()));
}
let niveau = -1, Q = NIVEAUX[1];
function memoriserNiveau() {
  try { sessionStorage.setItem('decor-niveau', String(niveauMesure)); } catch (e) {}
  try { localStorage.setItem(CLE_GPU, String(niveauMesure)); } catch (e) {}
}
function appliquerNiveau() {
  const n = niveauVoulu();
  if (n === niveau || n >= 3) return;
  const avant = Q; niveau = n; Q = NIVEAUX[n];
  if (!app) return;
  const r = Q.res < 1 ? Q.res : Math.min(W.devicePixelRatio || 1, Q.res);
  if (app.renderer.resolution !== r) { app.renderer.resolution = r; if (pret && !mode3d) cadrer(true); }
  brumes.forEach((b) => { b.visible = Q.brume; });
  // la salle 3D se recrée si elle n'est plus permise ou si les ombres changent
  if (mode3d && (!Q.salle3d || avant.ombres !== Q.ombres)) { quitter3D(); actuel = ''; demande = ''; pret = false; }
}

const VERTEX = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;
/* Décor peint + lumières qui vacillent. Deux lectures de texture par pixel. */
const FRAGMENT = `
in vec2 vUV;
uniform sampler2D uTexture;
uniform sampler2D uLum;
uniform float uLumi;
void main() {
  gl_FragColor = vec4(texture2D(uTexture, vUV).rgb + texture2D(uLum, vUV).rgb * uLumi, 1.0);
}`;

async function creer() {
  app = new Application();
  await app.init({
    preference: 'webgl',            // voir note en fin de fichier
    backgroundAlpha: 0,
    antialias: false,
    autoStart: false,
    resolution: 1,                  // réglée ensuite par appliquerNiveau()
    autoDensity: true,
    powerPreference: 'low-power',
    width: 2, height: 2,
  });
  const v = app.canvas;
  v.id = 'decor-moteur';
  v.setAttribute('aria-hidden', 'true');
  v.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none;opacity:0;transition:opacity .45s ease';
  v.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdu = true; masquer(); });

  scene = new Container();
  app.stage.addChild(scene);
  noir = texRonde(2, 'rgba(0,0,0,1)');
  shader = Shader.from({
    gl: { vertex: VERTEX, fragment: FRAGMENT },
    resources: {
      uTexture: Texture.WHITE.source, uLum: noir.source,
      decorUniformes: {
        uLumi: { value: 0, type: 'f32' },
      },
    },
  });
  const geo = new Geometry({
    attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1], aUV: [0, 0, 1, 0, 1, 1, 0, 1] },
    indexBuffer: [0, 1, 2, 0, 2, 3],
  });
  decor = new Mesh({ geometry: geo, shader });
  scene.addChild(decor);

  const tb = texBrume();
  for (let i = 0; i < 2; i++) {
    const b = new Sprite(tb);
    b.anchor.set(0.5); b.alpha = 0;
    brumes.push(b); scene.addChild(b);
  }
  const tp = texRonde(32, 'rgba(255,236,190,1)');
  particules = new ParticleContainer({ dynamicProperties: { position: true, color: true, vertex: false, rotation: false, uvs: false } });
  particules.blendMode = 'add';
  scene.addChild(particules);
  for (let i = 0; i < (souris ? 70 : 36); i++) {
    const p = new Particle({ texture: tp, x: 0, y: 0, anchorX: 0.5, anchorY: 0.5 });
    p.vx = (Math.random() - 0.5) * 0.15; p.vy = -0.05 - Math.random() * 0.12;
    p.phase = Math.random() * 6.28; p.taille = 0.15 + Math.random() * 0.35; p.prof = Math.random();
    p.scaleX = p.scaleY = p.taille;
    particules.addParticle(p);
  }
}

function masquer() {
  quitter3D();
  if (app) app.canvas.style.opacity = '0';
  H.classList.remove('decor-actif');
  pret = false; actuel = ''; demande = '';
}

function coucheVisible() {
  const c = D.querySelector('.ff-couche.ff-vu');
  if (!c) return null;
  const m = MOTIF.exec(getComputedStyle(c).backgroundImage || '');
  return m ? { el: c, nom: m[1] } : null;
}

function charger(src) {
  return new Promise((ok, ko) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = ko; i.src = src; });
}

async function basculer(info) {
  demande = info.nom;
  app.canvas.style.opacity = '0';
  if (SALLES_3D.test(info.nom) && salle3dPermise()) {
    try {
      const salle = await chargerSalle3D();
      await new Promise((r) => setTimeout(r, 350));
      if (demande !== info.nom || perdu) return;
      salle.monter(info.el, { souris, ombres: Q.ombres && souris, ratio: Q.res });
      mode3d = true; actuel = info.nom; pret = true; couche = info.el;
      H.classList.add('decor-actif');
      return;
    } catch (e) { mode3d = false; /* repli : décor peint ci-dessous */ }
  }
  quitter3D();
  try {
    const [img, lum] = await Promise.all([
      charger('decors/' + info.nom + '.webp'),
      charger('decors/lumieres/' + info.nom + '.webp').catch(() => null),
    ]);
    await new Promise((r) => setTimeout(r, 350));
    if (demande !== info.nom || perdu) return;
    texturesActuelles.forEach((t) => t.destroy(true));
    const ti = Texture.from(img), tl = lum ? Texture.from(lum) : null;
    texturesActuelles = [ti].concat(tl ? [tl] : []);
    shader.resources.uTexture = ti.source;
    shader.resources.uLum = (tl || noir).source;
    aLumieres = !!tl; imgL = ti.width; imgH = ti.height;
    const nuit = nuitOuSoir(info.nom);
    particules.visible = true;
    particules.particleChildren.forEach((p) => { p.tint = nuit ? 0xffd27a : 0xfff4e0; });
    actuel = info.nom; pret = true; couche = info.el;
    placer(); cadrer(true);
    H.classList.add('decor-actif');
    app.canvas.style.opacity = '1';
  } catch (e) {
    if (demande === info.nom) masquer();
  }
}

function placer() {
  const v = app.canvas;
  if (v.parentNode !== couche) couche.insertBefore(v, couche.firstChild);
}

/* Même cadrage que la couche CSS (background-size: cover + background-position). */
let cadre = { cw: 0, ch: 0, px: 0, py: 0 }, aCadrer = true, dernierCadrage = 0, observe = null, ro = null;
function surveillerTaille() {
  if (observe === couche) return;
  if (ro) ro.disconnect();
  observe = couche; aCadrer = true;
  if (W.ResizeObserver) { ro = new ResizeObserver(() => { aCadrer = true; }); ro.observe(couche); }
}
function cadrer(force) {
  surveillerTaille();
  const t = performance.now();
  if (!force && !aCadrer && t - dernierCadrage < 1000) return false;   // rien n'a bougé : aucune lecture
  aCadrer = false; dernierCadrage = t;
  const cw = couche.clientWidth, ch = couche.clientHeight;
  const cs = getComputedStyle(couche), pos = (cs.backgroundPosition || '50% 40%').split(' ');
  const px = (parseFloat(pos[0]) || 50) / 100, py = (parseFloat(pos[1] || pos[0]) || 40) / 100;
  if (!force && cw === cadre.cw && ch === cadre.ch && px === cadre.px && py === cadre.py) return false;
  cadre = { cw, ch, px, py };
  app.renderer.resize(cw, ch);
  const s = Math.max(cw / imgL, ch / imgH);
  const dw = imgL * s, dh = imgH * s, ox = (cw - dw) * px, oy = (ch - dh) * py;
  decor.x = ox; decor.y = oy; decor.scale.set(dw, dh);
  brumes.forEach((b, i) => { b.width = cw * 1.5; b.height = ch * 0.35; b.y = ch * (0.62 + i * 0.16); });
  particules.particleChildren.forEach((p) => { p.x = Math.random() * cw; p.y = ch * (0.3 + Math.random() * 0.65); });
  cadre.dw = dw; cadre.dh = dh; cadre.ox = ox; cadre.oy = oy;
  return true;
}

/* ---------- boucle ---------- */
let mesureN = 0, mesureDebut = 0, pretDepuis = 0, fenetresFluides = 0, dernierRendu = 0;
function surveiller(t) {
  if (W.__decorSansGardeFou) return;   // essais automatisés uniquement
  if (!pret) { mesureDebut = 0; pretDepuis = 0; return; }
  if (!pretDepuis) pretDepuis = t;
  if (t - pretDepuis < 2000) return;   // laisser le chargement se terminer
  if (!mesureDebut) { mesureDebut = t; mesureN = 0; return; }
  mesureN++;
  if (t - mesureDebut < 3000) return;
  const ips = mesureN / ((t - mesureDebut) / 1000);
  mesureDebut = t; mesureN = 0;
  const seuil = Q.ips === 60 ? 50 : 36;
  if (ips < seuil) {                                  // il manque des images : un cran plus bas
    niveauMesure = Math.min(3, niveau + 1); fenetresFluides = 0; memoriserNiveau();
    if (niveauMesure >= 3) tropLent = true;
  } else if (ips >= 57 && niveauMesure > tierJeu() && remontees < 2) {
    if (++fenetresFluides >= 4) {                    // 12 s de fluidité : on retente un cran plus haut
      niveauMesure--; remontees++; fenetresFluides = 0; memoriserNiveau();
    }
  } else fenetresFluides = 0;
}

function boucle(t) {
  try { etape(t); }
  catch (e) { perdu = true; enMarche = false; try { masquer(); } catch (e2) {} }
}
function etape(t) {
  surveiller(t);
  if (D.hidden || econome() || perdu || ecranCouvert()) { enMarche = false; masquer(); return; }
  requestAnimationFrame(boucle);
  appliquerNiveau();
  if (!pret && demande) return;                        // un décor se charge : on attend
  const ips = auRepos(t) ? 15 : (mode3d ? Q.ips : 30);
  if (t - dernierRendu < 1000 / ips - 3) return;   // 60 images/s : salle 3D seulement ; 15 au repos
  dernierRendu = t;
  const info = coucheVisible();
  if (!info) { if (pret) masquer(); return; }
  if (info.nom !== actuel && info.nom !== demande) { basculer(info); return; }
  if (!pret) return;
  const s3 = (t - t0) / 1000;
  if (mode3d) {                                       // seule la salle 3D a une caméra mobile
    if (!souris || t - dernierMouvement > 4000) {
      cible.x = Math.sin(s3 * 0.21) * 0.75;
      cible.y = Math.cos(s3 * 0.13) * 0.45;
    }
    cam.x += (cible.x - cam.x) * 0.05; cam.y += (cible.y - cam.y) * 0.05;
    if (info.el !== couche) { couche = info.el; W.Salle3D.monter(couche, { souris, ombres: Q.ombres && souris, ratio: Q.res }); }
    try { W.Salle3D.rendre(t, cam.x, cam.y); }
    catch (e) { quitter3D(); Q = Object.assign({}, Q, { salle3d: false }); W.__decorSans3D = true; actuel = ''; demande = ''; pret = false; }
    return;
  }
  if (info.el !== couche) { couche = info.el; placer(); cadrer(true); }
  placer();
  cadrer(false);

  const s = s3;
  const u = shader.resources.decorUniformes.uniforms;

  // lumières qui vacillent (lanternes, fenêtres)
  u.uLumi = aLumieres ? 0.35 + Math.sin(s * 7.3) * 0.07 + Math.sin(s * 13.1) * 0.05 : 0;

  // brume : glisse lentement, plus présente le soir et la nuit
  const nuit = nuitOuSoir(actuel);
  brumes.forEach((b, i) => {
    b.x = cadre.cw * (0.5 + Math.sin(s * (0.025 + i * 0.012) + i * 2) * 0.12);
    b.alpha = (nuit ? 0.55 : 0.35) * (0.8 + Math.sin(s * 0.2 + i) * 0.2);
  });

  // particules : lucioles le soir / la nuit, poussières en suspension le jour
  const cw = cadre.cw, ch = cadre.ch;
  const nVisibles = Math.round(particules.particleChildren.length * Q.part);
  for (let i = 0; i < particules.particleChildren.length; i++) {
    const p = particules.particleChildren[i];
    if (i >= nVisibles) { p.alpha = 0; continue; }
    p.x += p.vx + Math.sin(s * 0.6 + p.phase) * 0.12;
    p.y += p.vy;
    if (p.y < ch * 0.25 || p.x < -10 || p.x > cw + 10) { p.x = Math.random() * cw; p.y = ch * (0.6 + Math.random() * 0.4); }
    p.alpha = (nuit ? 0.75 : 0.35) * (0.5 + 0.5 * Math.sin(s * 1.7 + p.phase));
  }

  try { app.render(); }
  catch (e) { perdu = true; enMarche = false; masquer(); }   // pilote capricieux : décor CSS d'origine
}

function demarrer() {
  if (enMarche || perdu || econome() || ecranCouvert() || !app) return;
  enMarche = true; t0 = performance.now();
  requestAnimationFrame(boucle);
}

async function lancer() {
  if (econome() || !W.WebGLRenderingContext) return;
  // l'ancienne toile p25, si elle existe encore, s'efface
  const vieille = D.getElementById('p25-toile'); if (vieille) vieille.remove();
  try { await creer(); } catch (e) { app = null; return; }
  if (souris) {
    W.addEventListener('pointermove', (e) => {
      cible.x = (e.clientX / W.innerWidth - 0.5) * 2;
      cible.y = (e.clientY / W.innerHeight - 0.5) * 2;
      dernierMouvement = performance.now();
    }, { passive: true });
  }
  D.addEventListener('visibilitychange', demarrer);
  new MutationObserver(demarrer).observe(H, { attributes: true, attributeFilter: ['class', 'data-fx-tier'] });
  if (D.body) new MutationObserver(demarrer).observe(D.body, { attributes: true, attributeFilter: ['data-screen'] });
  if (mq && mq.addEventListener) mq.addEventListener('change', demarrer);
  appliquerNiveau();
  demarrer();
}

W.__decorEtat = () => ({ batterieFaible, repos: auRepos(performance.now()), couvert: ecranCouvert(), gpu: GPU, niveau, tierJeu: tierJeu(), niveauMesure, mode3d, moteur: !!app, renderer: app && app.renderer.name, pret, actuel, enMarche, perdu, econome: econome() });

let essais = 0;
(function attendre() {
  if (D.querySelector('.ff-couche')) { lancer(); return; }
  if (++essais < 40) setTimeout(attendre, 250);
})();

/* Note : le moteur démarre en WebGL. PixiJS sait aussi rendre en WebGPU
 * (preference: 'webgpu') ; on l'activera après des essais sur de vrais
 * appareils, le rendu WebGPU n'étant pas encore homogène selon les navigateurs. */
