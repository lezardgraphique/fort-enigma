/* Fort Énigma — service worker : le jeu reste jouable sans connexion.
   - La page du jeu : réseau d'abord (pour recevoir les mises à jour), copie
     en cache en repli quand il n'y a pas de réseau.
   - Icônes et manifeste : cache d'abord, rafraîchis en arrière-plan.
   - Météo, géolocalisation et chat du Gardien : jamais mis en cache, le jeu
     a déjà ses solutions de repli hors connexion. */
const VERSION = 'fort-enigma-v127';
const NOYAU = ['./', './index.html', './manifest.webmanifest', './icone-192.png', './icone-512.png', './icone-masquable-512.png', './favicon.ico', './favicon-32.png', './embleme-fort-enigma.png', './logo-fort-enigma-chargement.webp'];
// Décors haute définition : gardés dans un cache à part, « fort-enigma-images »,
// qui survit aux mises à jour du jeu. Avant, chaque nouvelle version
// re-téléchargeait de force tous les décors (5,4 Mo) chez chaque joueur.
//   - à l'installation : seuls les décors de l'accueil (~1 Mo) ;
//   - les autres : quand la page le demande, une fois le jeu chargé et au calme,
//     sauf en mode économie de données ou sur réseau lent (ils seront alors
//     mis en cache au fil de la partie, à la première visite de chaque univers) ;
//   - un décor déjà en cache est servi tout de suite et revérifié en arrière-plan
//     (requête conditionnelle : quelques octets s'il n'a pas changé).
const DECORS = ['./decors/carrousel-chevaux.webp', './decors/accueil_jour_L.webp', './decors/accueil_jour_P.webp', './decors/accueil_nuit_L.webp', './decors/accueil_nuit_P.webp', './decors/accueil_soir_L.webp', './decors/accueil_soir_P.webp', './decors/desert_L.webp', './decors/desert_P.webp', './decors/foraine_L.webp', './decors/foraine_P.webp', './decors/fort_L.webp', './decors/fort_P.webp', './decors/intro_L.webp', './decors/intro_P.webp', './decors/jungle_L.webp', './decors/jungle_P.webp', './decors/manoir_L.webp', './decors/manoir_P.webp', './decors/neon_L.webp', './decors/neon_P.webp', './decors/nocturne_L.webp', './decors/nocturne_P.webp', './decors/nordique_L.webp', './decors/nordique_P.webp', './decors/pirate_L.webp', './decors/pirate_P.webp', './decors/steampunk_L.webp', './decors/steampunk_P.webp', './decors/tresor_L.webp', './decors/tresor_P.webp'];
const IMAGES = 'fort-enigma-images';
const ACCUEIL = DECORS.filter((u) => u.indexOf('/accueil_') >= 0);

function manquants(liste) {
  return caches.open(IMAGES).then((c) => Promise.all(liste.map((u) => c.match(u).then((r) => (r ? null : u))))
    .then((l) => ({ c, l: l.filter(Boolean) })));
}
// un par un, pour ne pas saturer une petite connexion
function remplir(liste) {
  return manquants(liste).then(({ c, l }) => l.reduce((p, u) => p.then(() => c.add(u).catch(() => null)), Promise.resolve()));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      // la page n'est téléchargée qu'une fois (souvent juste revalidée : la visite vient de la charger),
      // puis rangée sous ses deux adresses « ./ » et « ./index.html »
      .then((c) => fetch('./').then((rep) => (rep && rep.ok ? Promise.all([c.put('./', rep.clone()), c.put('./index.html', rep)]) : null)).catch(() => null)
        .then(() => Promise.all(NOYAU.filter((u) => u !== './' && u !== './index.html').map((u) => c.add(u).catch(() => null)))))
      .then(() => remplir(ACCUEIL))
      .then(() => self.skipWaiting())
  );
});

// Une fois par version du jeu : chaque décor en cache est revérifié par une requête
// conditionnelle (If-None-Match / If-Modified-Since) : 304 = rien à télécharger,
// 200 = le décor a été repeint, on prend la nouvelle image.
function revalider() {
  const marque = new Request('__decors-revalides-' + VERSION);
  return caches.open(IMAGES).then((c) => c.match(marque).then((fait) => {
    if (fait) return null;
    return c.keys().then((reqs) => reqs.filter((r) => r.url.indexOf('/decors/') >= 0).reduce((p, r) => p.then(() => c.match(r).then((ancien) => {
      const h = {}; const et = ancien && ancien.headers.get('etag'); const lm = ancien && ancien.headers.get('last-modified');
      if (et) h['If-None-Match'] = et; else if (lm) h['If-Modified-Since'] = lm; else return null;
      return fetch(r.url, { headers: h, cache: 'no-store' }).then((rep) => (rep.status === 200 ? c.put(r, rep) : null)).catch(() => null);
    })), Promise.resolve())).then(() => c.put(marque, new Response('1')));
  }));
}

self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type !== 'completer-decors') return;
  e.waitUntil(revalider().then(() => (d.econome ? null : remplir(DECORS))).catch(() => null));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => {
        const anciens = cles.filter((k) => k !== VERSION && k !== IMAGES);
        // les joueurs déjà venus gardent leurs décors : on les reprend des anciennes versions
        return caches.open(IMAGES).then((img) => anciens.reduce((p, k) => p.then(() => caches.open(k)
          .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => /\/decors\//.test(new URL(r.url).pathname))
            .map((r) => img.match(r).then((deja) => deja ? null : c.match(r).then((rep) => rep && img.put(r, rep))))))))
          .catch(() => null), Promise.resolve()))
          .then(() => Promise.all(anciens.map((k) => caches.delete(k))));
      })
      .then(() => self.clients.claim())
  );
});

function avecDelai(promesse, ms) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('délai')), ms);
    promesse.then((r) => { clearTimeout(t); ok(r); }, (e) => { clearTimeout(t); ko(e); });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // API externes : réseau seul
  if (url.pathname.startsWith('/.netlify/') || url.pathname.startsWith('/api/')) return; // fonctions : réseau seul

  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    e.respondWith(
      avecDelai(fetch(req), 5000)
        .then((rep) => {
          if (rep && rep.ok) { const copie = rep.clone(); caches.open(VERSION).then((c) => c.put('./index.html', copie)); }
          return rep;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  if (url.pathname.indexOf('/decors/') >= 0 || url.pathname.indexOf('/musique/') >= 0) { // décors et musique : cache d'abord, réseau s'il manque
    e.respondWith(caches.open(IMAGES).then((c) => c.match(req).then((r) => r || fetch(req).then((rep) => {
      if (rep && rep.status === 200) c.put(req, rep.clone()).catch(() => null);
      return rep;
    }))).catch(() => fetch(req)));
    return;
  }
  e.respondWith(
    caches.match(req).then((enCache) => {
      const reseau = fetch(req).then((rep) => {
        if (rep && rep.ok) { const copie = rep.clone(); caches.open(VERSION).then((c) => c.put(req, copie)); }
        return rep;
      }).catch(() => enCache);
      return enCache || reseau;
    })
  );
});
