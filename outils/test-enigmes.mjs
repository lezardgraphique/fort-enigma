// Fort Énigma — vérifie les énigmes des habitants (calque fort-enigmes) en les résolvant
// par force brute, indépendamment des réponses écrites dans la banque.
// Usage : node outils/test-enigmes.mjs [index.html]
import { readFileSync } from 'node:fs';
const src = readFileSync(process.argv[2] || 'index.html', 'utf8');
const a = src.indexOf('/*BANQUE*/'), b = src.indexOf('/*FIN BANQUE*/');
if (a < 0 || b < 0) { console.error('Banque des énigmes introuvable'); process.exit(1); }
const BANQUE = new Function(src.slice(a, b) + '; return BANQUE;')();
const erreurs = [];
const ok = (c, m) => { if (!c) erreurs.push(m); };

// forme de chaque énigme
const ids = new Set();
BANQUE.forEach((p, i) => {
  const q = `énigme ${p.id}`;
  ok(!ids.has(p.id), q + ' : identifiant en double'); ids.add(p.id);
  ok(p.n === i + 1, q + ' : numéro hors de l’ordre');
  ok(['herisson', 'lapin', 'ourson', 'chouette'].includes(p.hab), q + ' : habitant inconnu');
  ok(p.valeur >= 10 && p.valeur <= 100, q + ' : valeur hors bornes');
  ok(Array.isArray(p.indices) && p.indices.length === 4 && p.indices.every(t => t.length > 10), q + ' : il faut 3 indices et un super-indice');
  ok(p.enonce.length > 40 && p.explication.length > 40 && p.titre.length > 3, q + ' : texte manquant');
  if (p.type === 'choix') {
    ok(Array.isArray(p.choix) && p.choix.length === 4 && new Set(p.choix).size === 4, q + ' : 4 choix distincts attendus');
    ok(Number.isInteger(p.reponse) && p.reponse >= 0 && p.reponse < p.choix.length, q + ' : réponse hors des choix');
  } else ok(p.type === 'nombre' && Number.isInteger(p.reponse), q + ' : réponse numérique attendue');
});
['herisson', 'lapin', 'ourson', 'chouette'].forEach(h => ok(BANQUE.filter(p => p.hab === h).length === 3, `${h} : 3 énigmes attendues`));

// résolution indépendante
const R = {};
R.e01 = (() => { let m = 0, pas = 0; while (m < 21) { pas++; m += 3; if (m < 21) m -= 1; } return pas; })();
R.e02 = (() => { for (let x = 1; x < 500; x++) { let r = x - (x / 2 + 1); if (!Number.isInteger(r) || r < 0) continue; let s = r - (r / 2 + 1); if (s === 3) return x; } })();
R.e03 = (() => { // une seule tasse touchée : on essaie tous les gestes « verser i dans j » et « déplacer i »
  const but = '101010', debut = [1, 1, 1, 0, 0, 0], gestes = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (i !== j && debut[i] && !debut[j]) { const t = debut.slice(); t[i] = 0; t[j] = 1; if (t.join('') === but) gestes.push(`verser ${i + 1}→${j + 1}`); }
  for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { const t = debut.slice(); const [c] = t.splice(i, 1); t.splice(k, 0, c); if (t.join('') === but) gestes.push(`déplacer ${i + 1}`); }
  return gestes; })();
R.e04 = (() => { const res = []; const perm = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
  perm(['rouge', 'bleue', 'verte', 'jaune']).forEach(o => { const P = c => o.indexOf(c); if (P('rouge') + 1 === P('verte') && P('bleue') !== 0 && P('bleue') !== 3 && P('jaune') > P('verte')) res.push(o); }); return res; })();
R.e05 = (() => { let n = 0, k = 1; while (k < 9) { k *= 3; n++; } return n; })();   // 3^n issues pour 9 pièces
R.e06 = (() => { for (let n = 1; n < 100; n++) if (3 * n + 10 === 2 * (n + 10)) return 3 * n; })();
R.e07 = (() => { const reel = 6 * 60, affiche = reel - 6 * 4; return `${12 + Math.floor(affiche / 60)} h ${String(affiche % 60).padStart(2, '0')}`; })();
R.e08 = (() => { const s = [2, 3, 5, 9, 17]; return s[4] + 2 * (s[4] - s[3]); })();
R.e09 = (() => { // plus court chemin sur les états (rive de chacun + lanterne)
  const t = [1, 2, 5, 10], cible = 0b11111; const dist = new Map([[0, 0]]); const file = [[0, 0]];
  while (file.length) { file.sort((x, y) => x[1] - y[1]); const [e, d] = file.shift(); if (d > dist.get(e)) continue; if (e === cible) return d;
    const lanterne = (e >> 4) & 1, ici = [0, 1, 2, 3].filter(i => ((e >> i) & 1) === lanterne);
    const groupes = []; ici.forEach(i => { groupes.push([i]); ici.forEach(j => { if (j > i) groupes.push([i, j]); }); });
    groupes.forEach(g => { let n = e ^ 0b10000; g.forEach(i => { n ^= 1 << i; }); const nd = d + Math.max(...g.map(i => t[i])); if (!dist.has(n) || nd < dist.get(n)) { dist.set(n, nd); file.push([n, nd]); } }); } })();
R.e10 = (() => { let n = 0; for (let k = 1; k <= 3; k++) n += (3 - k + 1) ** 2; return n; })();
R.e11 = (() => { const res = []; for (const A of ['bleu', 'rouge']) for (const B of ['bleu', 'rouge']) { const dit = (qui, vrai) => (qui === 'bleu') === vrai; if (dit(A, B === 'rouge') && dit(B, A === B)) res.push(A + '/' + B); } return res; })();
R.e12 = (() => { let n = 0; for (let m = 1; m < 120; m++) if (m % 6 === 0 && m % 8 === 0) n++; return n; })();

const P = id => BANQUE.find(p => p.id === id);
ok(R.e01 === P('e01').reponse, `e01 : le calcul donne ${R.e01}`);
ok(R.e02 === P('e02').reponse, `e02 : le calcul donne ${R.e02}`);
ok(R.e03.length === 1 && R.e03[0] === 'verser 2→5' && P('e03').choix[P('e03').reponse].includes('2ᵉ tasse dans la 5ᵉ'), `e03 : gestes possibles ${R.e03}`);
ok(R.e04.length === 1 && R.e04[0][0] === 'rouge' && /rouge/.test(P('e04').choix[P('e04').reponse]), `e04 : ordres possibles ${JSON.stringify(R.e04)}`);
ok(P('e05').choix[P('e05').reponse].startsWith(String(R.e05)), `e05 : le calcul donne ${R.e05}`);
ok(R.e06 === P('e06').reponse, `e06 : le calcul donne ${R.e06}`);
ok(P('e07').choix[P('e07').reponse] === R.e07, `e07 : le calcul donne ${R.e07}`);
ok(R.e08 === P('e08').reponse, `e08 : le calcul donne ${R.e08}`);
ok(R.e09 === P('e09').reponse, `e09 : le calcul donne ${R.e09}`);
ok(R.e10 === P('e10').reponse, `e10 : le calcul donne ${R.e10}`);
ok(R.e11.length === 1 && R.e11[0] === 'bleu/rouge' && /premier est bleu, le second rouge/.test(P('e11').choix[P('e11').reponse]), `e11 : solutions ${R.e11}`);
ok(R.e12 === P('e12').reponse, `e12 : le calcul donne ${R.e12}`);

if (erreurs.length) { erreurs.forEach(e => console.error('✗ ' + e)); process.exit(1); }
console.log(`Énigmes des habitants : ${BANQUE.length} énigmes vérifiées, toutes justes et uniques.`);
