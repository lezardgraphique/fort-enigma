// Fort Énigma — composition de la bande-son (cinq morceaux originaux).
// Chaque morceau est écrit note par note, puis rendu avec la banque de sons GeneralUser GS
// (instruments réellement enregistrés, libres pour tout usage). Sortie : un fichier MIDI par morceau.
import fs from 'node:fs';

const PPQ = 480;
function vlq(n) { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; }
function ecrireMidi(evts, chemin) {
  evts.sort((a, b) => a.t - b.t || a.o - b.o);
  const d = []; let t0 = 0;
  for (const e of evts) { const t = Math.max(0, Math.round(e.t)); d.push(...vlq(t - t0), ...e.b); t0 = t; }
  d.push(0, 0xff, 0x2f, 0);
  const hd = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 255, PPQ & 255];
  const tl = d.length, tr = [0x4d, 0x54, 0x72, 0x6b, (tl >>> 24) & 255, (tl >>> 16) & 255, (tl >>> 8) & 255, tl & 255];
  fs.writeFileSync(chemin, Buffer.from([...hd, ...tr, ...d]));
}

// hasard reproductible (humanisation identique à chaque rendu)
let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const hum = (a) => (r() - .5) * 2 * a;

class Morceau {
  constructor(nom, bpm, mesure) { this.nom = nom; this.bpm = bpm; this.mesure = mesure; this.e = []; this.pistes = {}; }
  piste(nom, canal, prog, { vol = 100, pan = 64, rev = 40, cho = 0, banque = 0 } = {}) {
    this.pistes[nom] = canal;
    const c = (b) => this.e.push({ t: 0, o: 0, b });
    c([0xb0 | canal, 0, banque]); c([0xc0 | canal, prog]);
    c([0xb0 | canal, 7, vol]); c([0xb0 | canal, 10, pan]); c([0xb0 | canal, 91, rev]); c([0xb0 | canal, 93, cho]);
  }
  // t et d en temps (noires), n note MIDI, v vélocité
  n(piste, t, d, n, v = 80, flou = .012) {
    const c = this.pistes[piste]; const a = (t + hum(flou)) * PPQ, b = a + Math.max(.05, d) * PPQ * .98;
    v = Math.max(1, Math.min(127, Math.round(v + hum(5))));
    this.e.push({ t: a, o: 2, b: [0x90 | c, n, v] }, { t: b, o: 1, b: [0x80 | c, n, 0] });
  }
  cc(piste, t, num, val) { this.e.push({ t: t * PPQ, o: 0, b: [0xb0 | this.pistes[piste], num, val] }); }
  // le morceau joué trois fois de suite : on en garde la deuxième reprise (boucle sans couture)
  ecrire(dossier, longueurTemps) {
    const L = longueurTemps, base = this.e.slice(), tout = [{ t: 0, o: 0, b: [0xff, 0x51, 3, ...(() => { const u = Math.round(60e6 / this.bpm); return [(u >> 16) & 255, (u >> 8) & 255, u & 255]; })()] }];
    const init = base.filter((e) => e.t === 0 && e.o === 0);
    const reste = base.filter((e) => !(e.t === 0 && e.o === 0));
    tout.push(...init);
    for (let k = 0; k < 3; k++) for (const e of reste) if (e.t + k * L * PPQ >= 0) tout.push({ ...e, t: e.t + k * L * PPQ });
    ecrireMidi(tout, `${dossier}/${this.nom}.mid`);
    return { nom: this.nom, boucle: L * 60 / this.bpm };
  }
}

// ---------- aides d'harmonie ----------
const NOTES = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
function accord(nom) { // « Dm », « F », « Bbmaj7 », « Em7 », « A », « C7sus »…
  const m = nom.match(/^([A-G][b#]?)(.*)$/), r = NOTES[m[1]], q = m[2];
  let iv = [0, 4, 7];
  if (q === 'm') iv = [0, 3, 7]; else if (q === 'maj7') iv = [0, 4, 7, 11]; else if (q === 'm7') iv = [0, 3, 7, 10];
  else if (q === 'm9') iv = [0, 3, 7, 10, 14]; else if (q === '7') iv = [0, 4, 7, 10]; else if (q === '7sus') iv = [0, 5, 7, 10]; else if (q === '5') iv = [0, 7];
  return { r, iv };
}
const bas = (a, oct) => 12 * (oct + 1) + a.r;                       // fondamentale à l'octave voulue
function voix(a, centre) {                                            // notes de l'accord serrées autour d'un centre
  return a.iv.map((i) => { let m = a.r + i; while (m < centre - 6) m += 12; while (m >= centre + 6) m -= 12; return m; }).sort((x, y) => x - y);
}
const mel = (M, piste, debut, lignes, v, tr = 0, fl) => lignes.forEach((bar, i) => bar.forEach(([t, d, n]) => n && M.n(piste, debut + i * M.mesure + t, d, n + tr, v + (t === 0 ? 6 : 0), fl)));

const SORTIE = 'midi'; fs.mkdirSync(SORTIE, { recursive: true });
const infos = [];

/* =====================================================================
   1. « Le marché » — taverne médiévale, ré dorien, 6/8 (noire pointée = 96)
   ===================================================================== */
{
  const M = new Morceau('marche', 144, 3);
  M.piste('flute', 0, 74, { vol: 92, pan: 74, rev: 50 });      // flûte à bec
  M.piste('viele', 1, 110, { vol: 78, pan: 48, rev: 45 });     // vièle (fiddle)
  M.piste('luth', 2, 24, { vol: 100, pan: 56, rev: 35 });      // luth (guitare nylon)
  M.piste('basse', 3, 42, { vol: 92, pan: 64, rev: 30 });      // violoncelle
  M.piste('tympanon', 4, 15, { vol: 64, pan: 86, rev: 55 });   // tympanon
  M.piste('perc', 9, 0, { vol: 92, pan: 64, rev: 35 });
  const e = (a, b, c, d, f, g) => [[0, .5, a], [.5, .5, b], [1, .5, c], [1.5, .5, d], [2, .5, f], [2.5, .5, g]];
  const A = [e(69, 74, 74, 77, 76, 74), e(76, 72, 72, 67, 72, 76), e(74, 69, 65, 69, 74, 77), [[0, 1, 76], [1, .5, 72], [1.5, 1.5, 69]],
    e(69, 74, 74, 77, 76, 74), e(79, 76, 72, 76, 74, 72), e(71, 67, 71, 74, 72, 71), [[0, 1, 69], [1, .5, 64], [1.5, 1.5, 62]]];
  const B = [e(72, 77, 77, 81, 79, 77), [[0, .5, 76], [.5, .5, 79], [1, .5, 76], [1.5, 1.5, 72]], e(74, 77, 74, 70, 74, 77), [[0, 1, 81], [1, .5, 79], [1.5, 1.5, 77]],
    e(77, 81, 77, 74, 77, 81), e(76, 81, 76, 72, 76, 81), e(79, 77, 76, 74, 76, 71), [[0, 1, 76], [1, .5, 73], [1.5, 1.5, 69]]];
  const hA = ['Dm', 'C', 'Dm', 'Am', 'Dm', 'C', 'G', 'Dm'], hB = ['F', 'C', 'Bb', 'F', 'Dm', 'Am', 'G', 'A'];
  const plan = [['i', ['Dm', 'C', 'Dm', 'A']], ['A1', hA], ['A2', hA], ['B1', hB], ['B2', hB], ['A3', hA]];
  let bar = 0;
  for (const [sec, hh] of plan) {
    hh.forEach((h, i) => {
      const a = accord(h), t = (bar + i) * 3, R = bas(a, 2), T = voix(a, 57);
      // luth : arpège de gigue
      [R + 12, T[1], T[2], T[0] + 12, T[2], T[1]].forEach((n, k) => M.n('luth', t + k * .5, .55, n, k === 0 ? 74 : k === 3 ? 66 : 56));
      // violoncelle : fondamentale et quinte, détachées
      M.n('basse', t, 1.2, R, 82); M.n('basse', t + 1.5, 1.2, R + 7, 70);
      // percussions : tambour sur les temps, tambourin entre
      M.n('perc', t, .3, 64, sec === 'i' ? 70 : 92); M.n('perc', t + 1.5, .3, 64, 76);
      if (sec !== 'i') { [.5, 1, 2, 2.5].forEach((x) => M.n('perc', t + x, .2, 54, x === 1 || x === 2.5 ? 52 : 40)); M.n('perc', t + 1.5, .2, 63, 58); }
      if (sec === 'B2' || sec === 'A3') M.n('tympanon', t, 2.6, T[2] + 12, 60), M.n('tympanon', t + 1.5, 1.2, T[1] + 12, 48);
    });
    const t0 = bar * 3;
    if (sec === 'A1') mel(M, 'flute', t0, A, 86);
    if (sec === 'A2') { mel(M, 'flute', t0, A, 90); mel(M, 'viele', t0, A, 62, -12); }
    if (sec === 'B1') mel(M, 'viele', t0, B, 88);
    if (sec === 'B2') { mel(M, 'viele', t0, B, 88); mel(M, 'flute', t0, B, 70, 0); }
    if (sec === 'A3') { mel(M, 'flute', t0, A, 94); mel(M, 'viele', t0, A, 70, -12); }
    if (sec === 'i') M.n('perc', t0, .5, 55, 50);                   // petit coup de cymbale au départ
    bar += hh.length;
  }
  infos.push(M.ecrire(SORTIE, bar * 3));
}

/* =====================================================================
   2. « Le Fort la nuit » — conte doux, fa majeur, 3/4 à 84
   ===================================================================== */
{
  const M = new Morceau('nuit', 84, 3);
  M.piste('harpe', 0, 46, { vol: 104, pan: 52, rev: 70 });
  M.piste('celesta', 1, 8, { vol: 84, pan: 76, rev: 80 });
  M.piste('boite', 2, 10, { vol: 70, pan: 90, rev: 85 });
  M.piste('flute', 3, 73, { vol: 80, pan: 70, rev: 75 });
  M.piste('cordes', 4, 49, { vol: 66, pan: 64, rev: 80 });
  M.piste('cor', 5, 60, { vol: 52, pan: 40, rev: 80 });
  const q = (a, b, c) => [[0, 1, a], [1, 1, b], [2, 1, c]];
  const A = [[[0, 2, 81], [2, 1, 84]], q(81, 79, 77), [[0, 2, 77], [2, 1, 74]], [[0, 3, 76]], [[0, 2, 81], [2, 1, 84]], q(88, 86, 84), q(86, 82, 79), [[0, 3, 77]]];
  const B = [q(74, 77, 82), [[0, 2, 81], [2, 1, 77]], q(79, 82, 86), [[0, 2, 84], [2, 1, 76]], q(77, 81, 86), [[0, 2, 86], [2, 1, 84]], q(82, 81, 79), [[0, 3, 77]]];
  const hA = [['F'], ['Dm'], ['Bb'], ['C'], ['F'], ['Am'], ['Bb', 'C'], ['F']], hB = [['Bb'], ['F'], ['Gm'], ['C'], ['Dm'], ['Bb'], ['Gm', 'C'], ['F']];
  const hI = [['F'], ['Dm'], ['Bb'], ['C']];
  const plan = [['i', hI], ['A1', hA], ['B1', hB], ['A2', hA], ['B2', hB], ['o', hI]];
  let bar = 0;
  for (const [sec, hh] of plan) {
    hh.forEach((hs, i) => {
      const t = (bar + i) * 3;
      hs.forEach((h, j) => {
        const a = accord(h), tt = t + j * (3 / hs.length), R = bas(a, 2), T = voix(a, 62), n = hs.length === 1 ? 6 : 3;
        // harpe : arpège montant puis redescendant, en croches
        const arp = [R, R + 7, T[0] + 12, T[1] + 12, T[2] + 12, T[1] + 12];
        for (let k = 0; k < n; k++) M.n('harpe', tt + k * .5, 2.2, arp[k], k === 0 ? 70 : 52 - k * 2, .02);
        if (sec !== 'i' && sec !== 'o' && sec !== 'A1') T.forEach((x) => M.n('cordes', tt, 3 / hs.length, x, 48));
        if (sec === 'B2') M.n('cor', tt, 3 / hs.length, T[0] - 12 < 48 ? T[0] : T[0] - 12, 44);
      });
    });
    const t0 = bar * 3;
    if (sec === 'A1') mel(M, 'celesta', t0, A, 74, 0, .02);
    if (sec === 'B1') mel(M, 'flute', t0, B, 76, -12, .02);
    if (sec === 'A2') { mel(M, 'boite', t0, A, 70, 0, .02); mel(M, 'celesta', t0, A, 50, -12, .02); }
    if (sec === 'B2') { mel(M, 'flute', t0, B, 80, -12, .02); mel(M, 'celesta', t0, B, 40, 0, .02); }
    if (sec === 'o') [[0, 84], [3, 81], [6, 77], [9, 76]].forEach(([x, n]) => M.n('boite', t0 + x, 2.6, n, 46));
    bar += hh.length;
  }
  infos.push(M.ecrire(SORTIE, bar * 3));
}

/* =====================================================================
   3. « L'épreuve » — orchestre d'aventure, ré mineur, 4/4 à 126
   ===================================================================== */
{
  const M = new Morceau('epreuve', 126, 4);
  M.piste('ostinato', 0, 48, { vol: 92, pan: 58, rev: 45 });   // cordes en détaché
  M.piste('violons', 1, 49, { vol: 96, pan: 44, rev: 60 });    // cordes legato (mélodie)
  M.piste('cors', 2, 60, { vol: 106, pan: 72, rev: 60 });
  M.piste('cuivres', 3, 61, { vol: 84, pan: 64, rev: 50 });
  M.piste('basses', 4, 43, { vol: 100, pan: 64, rev: 35 });    // contrebasses
  M.piste('timbales', 5, 47, { vol: 104, pan: 64, rev: 45 });
  M.piste('taiko', 6, 116, { vol: 90, pan: 64, rev: 40 });
  M.piste('trompettes', 7, 56, { vol: 70, pan: 84, rev: 55 });
  M.piste('perc', 9, 48, { vol: 86, pan: 64, rev: 50 });       // kit d'orchestre
  const A = [[[0, 1, 62], [1, 3, 69]], [[0, 1, 67], [1, 1, 69], [2, 1, 70], [3, 1, 69]], [[0, 2, 65], [2, 2, 62]], [[0, 3, 64], [3, 1, 67]],
    [[0, 1, 69], [1, 3, 74]], [[0, 1, 72], [1, 1, 70], [2, 1, 69], [3, 1, 67]], [[0, 2, 70], [2, 2, 67]], [[0, 4, 69]]];
  const B = [[[0, 2, 74], [2, 2, 77]], [[0, 1, 77], [1, 1, 76], [2, 1, 74], [3, 1, 72]], [[0, 2, 70], [2, 2, 74]], [[0, 4, 69]],
    [[0, 1, 74], [1, 1, 77], [2, 2, 82]], [[0, 2, 81], [2, 2, 79]], [[0, 2, 76], [2, 2, 73]], [[0, 4, 69]]];
  const hA = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Bb', 'Gm', 'A'], hB = ['Bb', 'F', 'Gm', 'Dm', 'Bb', 'C', 'A', 'A'];
  const plan = [['i', ['Dm', 'Dm', 'Bb', 'A']], ['A1', hA], ['B1', hB], ['A2', hA], ['p', ['Bb', 'C', 'Dm', 'A']]];
  let bar = 0;
  for (const [sec, hh] of plan) {
    hh.forEach((h, i) => {
      const a = accord(h), t = (bar + i) * 4, R = bas(a, 2), tension = sec === 'p' ? i / 3 : 0;
      [0, 0, 12, 0, 7, 0, 12, 7].forEach((x, k) => M.n('ostinato', t + k * .5, .32, R + 12 + x, (k % 2 ? 62 : 80) + tension * 20));
      [0, 1, 2, 3].forEach((k) => M.n('basses', t + k, .7, R, k === 0 ? 92 : 72));
      M.n('timbales', t, .8, a.r === 2 ? 50 : 45, 96); M.n('timbales', t + 2, .8, a.r === 2 ? 45 : 50, 80);
      if (i === hh.length - 1 || sec === 'p') for (let k = 0; k < 8; k++) M.n('timbales', t + 2 + k * .25, .2, 45, 50 + k * 8 + tension * 20);
      if (sec !== 'i') { M.n('taiko', t, .8, 48, 86); if (sec === 'p' || sec === 'A2') M.n('taiko', t + 2.5, .6, 48, 74); }
      if (sec === 'B1') voix(a, 60).forEach((x) => { M.n('cuivres', t, .6, x, 88); M.n('cuivres', t + 1.5, .5, x, 76); });
      if (sec === 'p') voix(a, 64).forEach((x) => M.n('cuivres', t, 4, x, 60 + tension * 30));
      if (i === 0) M.n('perc', t, 2, 49, sec === 'i' ? 70 : 96);      // cymbale au début de chaque section
    });
    const t0 = bar * 4;
    if (sec === 'A1') mel(M, 'cors', t0, A, 96);
    if (sec === 'B1') mel(M, 'violons', t0, B, 92);
    if (sec === 'A2') { mel(M, 'cors', t0, A, 104); mel(M, 'trompettes', t0, A, 80, 12); mel(M, 'violons', t0, A, 70, 12); }
    bar += hh.length;
  }
  infos.push(M.ecrire(SORTIE, bar * 4));
}

/* =====================================================================
   4. « Lo-fi » — menus et nuit façon lo-fi, do majeur, 4/4 à 78, croches chaloupées
   ===================================================================== */
const sw = (t) => (Math.abs((t % 1) - .5) < 1e-6 ? t + .09 : t);      // chaloupé des croches
{
  const M = new Morceau('lofi', 78, 4);
  M.piste('piano', 0, 4, { vol: 92, pan: 56, rev: 55, cho: 40 });    // piano électrique
  M.piste('guitare', 1, 26, { vol: 90, pan: 76, rev: 60, cho: 50 }); // guitare jazz
  M.piste('basse', 2, 33, { vol: 98, pan: 64, rev: 20 });
  M.piste('nappe', 3, 89, { vol: 52, pan: 64, rev: 80 });            // nappe chaude
  M.piste('perc', 9, 0, { vol: 84, pan: 64, rev: 30 });
  const G = [[[.5, .5, 76], [1, .5, 79], [1.5, 1, 81], [3, 1, 79]], [[0, 1.5, 76], [2, .5, 74], [2.5, .5, 72], [3, 1, 74]],
    [[.5, .5, 72], [1, .5, 74], [1.5, 1.5, 77], [3.5, .5, 76]], [[0, 1, 74], [1, 2.5, 72]],
    [[.5, .5, 74], [1, .5, 77], [1.5, 1, 81], [3, .5, 79], [3.5, .5, 77]], [[0, 2, 76], [2.5, .5, 72], [3, 1, 74]],
    [[0, .5, 70], [.5, .5, 74], [1, 1, 77], [2, 1, 74], [3, 1, 72]], [[0, 3, 72], [3, 1, 70]]];
  const h = ['Fmaj7', 'Em7', 'Dm9', 'Cmaj7', 'Bbmaj7', 'Am7', 'Gm7', 'C7sus'];
  const plan = [['i', h], ['A', h], ['B', h]];
  let bar = 0;
  for (const [sec, hh] of plan) {
    hh.forEach((c, i) => {
      const a = accord(c), t = (bar + i) * 4, R = bas(a, 2), V = voix(a, 62);
      V.forEach((x, k) => { M.n('piano', t + k * .015, 1.4, x, 58); M.n('piano', sw(t + 1.5) + k * .015, 2.3, x, 50); });
      M.n('basse', t, 1.3, R, 84); M.n('basse', sw(t + 2.5), .45, R + 7, 66); M.n('basse', t + 3, .9, R + (i % 2 ? 10 : 12), 70);
      if (sec !== 'i') V.forEach((x) => M.n('nappe', t, 4, x, 42));
      // batterie feutrée : grosse caisse, caisse claire paresseuse, charleston chaloupé
      [0, sw(1.5), 2.5].forEach((x, k) => (sec !== 'i' || k === 0) && M.n('perc', t + x, .2, 36, k ? 70 : 86));
      if (sec !== 'i' || i >= 4) [1, 3].forEach((x) => M.n('perc', t + x + .03, .2, 38, 64));
      for (let k = 0; k < 8; k++) M.n('perc', t + sw(k * .5), .1, k === 7 && i % 4 === 3 ? 46 : 42, k % 2 ? 34 : 50);
    });
    if (sec === 'A') mel(M, 'guitare', bar * 4, G.map((b) => b.map(([t, d, n]) => [sw(t), d, n])), 74, -12, .03);
    if (sec === 'B') mel(M, 'guitare', bar * 4, G.map((b) => b.map(([t, d, n]) => [sw(t), d, n])), 66, 0, .03);
    bar += hh.length;
  }
  infos.push(M.ecrire(SORTIE, bar * 4));
}

/* =====================================================================
   5. « Rock » — épreuves en lo-fi rock, mi mineur, 4/4 à 118
   ===================================================================== */
{
  const M = new Morceau('rock', 118, 4);
  M.piste('rythmique', 0, 29, { vol: 88, pan: 40, rev: 25 });   // guitare saturée (accords de puissance)
  M.piste('rythmique2', 1, 29, { vol: 84, pan: 88, rev: 25 });  // doublée à droite
  M.piste('solo', 2, 30, { vol: 86, pan: 64, rev: 55 });        // guitare distorsion (mélodie)
  M.piste('basse', 3, 34, { vol: 100, pan: 64, rev: 15 });
  M.piste('orgue', 4, 17, { vol: 48, pan: 64, rev: 50 });
  M.piste('perc', 9, 16, { vol: 96, pan: 64, rev: 30 });        // kit « power »
  const L = [[[0, 1, 71], [1, .5, 74], [1.5, 1.5, 76], [3, 1, 74]], [[0, 2, 72], [2, 1, 71], [3, 1, 67]], [[0, 1, 67], [1, 1, 71], [2, 2, 74]], [[0, 3, 74], [3, .5, 76], [3.5, .5, 78]],
    [[0, 1.5, 76], [1.5, .5, 74], [2, 2, 72]], [[0, 1, 72], [1, 1, 76], [2, 2, 79]], [[0, 2, 76], [2, 1, 74], [3, 1, 71]], [[0, 4, 71]]];
  const h1 = ['E', 'C', 'G', 'D', 'E', 'C', 'G', 'D'], h2 = ['Am', 'C', 'Em', 'B', 'Am', 'C', 'Em', 'B'];
  const plan = [['i', ['E', 'C', 'G', 'D']], ['R', h1], ['S', h2], ['R2', h1], ['S2', h2]];
  let bar = 0;
  for (const [sec, hh] of plan) {
    hh.forEach((c, i) => {
      const a = accord(c), t = (bar + i) * 4; let R = 40 + ((a.r - 4 + 12) % 12); if (R > 47) R -= 12; R += 12;
      const pw = [R, R + 7, R + 12];
      for (let k = 0; k < 8; k++) {
        const ouvert = k === 0 || k === 3, d = ouvert ? 1.3 : .28, v = ouvert ? 96 : 74;
        if (sec === 'i' && k > 0 && i < 2) continue;
        pw.forEach((x) => { M.n('rythmique', t + k * .5, d, x, v, .008); M.n('rythmique2', t + k * .5 + .012, d, x, v - 6, .008); });
        M.n('basse', t + k * .5, .42, R - 12, k % 2 ? 76 : 92);
      }
      if (sec !== 'i') {
        [0, 1.5, 2, 3.5].forEach((x) => M.n('perc', t + x, .2, 36, x === 0 ? 110 : 90));
        [1, 3].forEach((x) => M.n('perc', t + x, .2, 38, 104));
        for (let k = 0; k < 8; k++) M.n('perc', t + k * .5, .1, 42, k % 2 ? 60 : 84);
        if (i === 0) M.n('perc', t, 2, 49, 100);
        if (i === hh.length - 1) [3, 3.25, 3.5, 3.75].forEach((x, k) => M.n('perc', t + x, .2, [50, 48, 45, 43][k], 96));
      } else if (i >= 2) [1, 3].forEach((x) => M.n('perc', t + x, .2, 38, 80));
      if (sec === 'S' || sec === 'S2') voix(a, 64).forEach((x) => M.n('orgue', t, 4, x, 54));
    });
    if (sec === 'S') mel(M, 'solo', bar * 4, L, 92);
    if (sec === 'S2') mel(M, 'solo', bar * 4, L, 98, 12);
    bar += hh.length;
  }
  infos.push(M.ecrire(SORTIE, bar * 4));
}

fs.writeFileSync(`${SORTIE}/infos.json`, JSON.stringify(infos, null, 1));
console.log(infos.map((x) => `${x.nom} : boucle ${x.boucle.toFixed(2)} s`).join('\n'));
