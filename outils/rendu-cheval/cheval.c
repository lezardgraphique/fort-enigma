// Rendu d'un cheval de manège par champ de distance (SDF), 36 angles, orthographique.
// Sortie : pour chaque pixel, 7 octets : matériau, diffus, spéculaire, occlusion, liseré, motif, profondeur
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct { float x, y, z; } v3;
static inline v3 V(float x, float y, float z) { v3 r = {x, y, z}; return r; }
static inline v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline v3 sub(v3 a, v3 b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline v3 mul(v3 a, float s) { return V(a.x * s, a.y * s, a.z * s); }
static inline float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(v3 a) { return sqrtf(dot(a, a)); }
static inline v3 nrm(v3 a) { float l = len(a); return mul(a, 1.f / (l + 1e-9f)); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float smin(float a, float b, float k) { float h = clampf(.5f + .5f * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h); }
static float ell(v3 p, v3 c, v3 r) { v3 q = sub(p, c); v3 a = V(q.x / r.x, q.y / r.y, q.z / r.z); float k0 = len(a); v3 b = V(q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z)); float k1 = len(b); return k0 * (k0 - 1.f) / (k1 + 1e-9f); }
// cône arrondi de a (rayon ra) à b (rayon rb)
static float cone(v3 p, v3 a, v3 b, float ra, float rb) { v3 pa = sub(p, a), ba = sub(b, a); float h = clampf(dot(pa, ba) / dot(ba, ba), 0, 1); return len(sub(pa, mul(ba, h))) - (ra + (rb - ra) * h); }
static float coneT(v3 p, v3 a, v3 b, float *t) { v3 pa = sub(p, a), ba = sub(b, a); *t = clampf(dot(pa, ba) / dot(ba, ba), 0, 1); return 0; }

enum { M_ROBE = 1, M_CRIN, M_SABOT, M_TAPIS, M_GALON, M_CUIR, M_LAITON, M_OEIL, M_BRIDE, M_NEZ, M_PEAU, M_MANTEAU, M_PANT, M_BONNET, M_POMPON, M_CHEVEUX, M_BOTTE };
static int CAV = 0; // 0 sans cavalier, 1 enfant (bonnet à pompon), 2 femme (cheveux), 3 homme (casquette)
static float jambe(v3 p, v3 a, v3 b, v3 c, v3 d, float r0, float r1, float r2) {
  float s = cone(p, a, b, r0, r1); s = smin(s, cone(p, b, c, r1 * .92f, r2), .04f); s = smin(s, cone(p, c, d, r2, r2 * .95f), .02f); return s;
}
static float sabot(v3 p, v3 c, v3 d) { return cone(p, c, d, .041f, .052f); }
// pose : jambes au galop de manège ; zs = ±1 côté
static void pattes(v3 *J) {
  // antérieur proche, antérieur loin, postérieur proche, postérieur loin : 4 points + sabot (5)
  v3 P[20] = {
    V(.40f, -.10f, .12f), V(.60f, -.32f, .13f), V(.50f, -.49f, .13f), V(.53f, -.55f, .13f), V(.55f, -.59f, .13f),
    V(.40f, -.10f, -.12f), V(.48f, -.42f, -.12f), V(.58f, -.64f, -.12f), V(.60f, -.70f, -.12f), V(.61f, -.75f, -.12f),
    V(-.42f, -.06f, .12f), V(-.66f, -.33f, .13f), V(-.88f, -.46f, .13f), V(-.93f, -.48f, .13f), V(-.97f, -.50f, .13f),
    V(-.42f, -.06f, -.12f), V(-.50f, -.40f, -.12f), V(-.60f, -.64f, -.12f), V(-.61f, -.70f, -.12f), V(-.62f, -.75f, -.12f) };
  memcpy(J, P, sizeof P);
}
static v3 JP[20];
static float scene(v3 p, int *mat) {
  float d, m = 1e9f; int mt = 0, i;
  // corps : ventre, poitrail, croupe, masses de l'épaule et de la cuisse
  float c = ell(p, V(0, 0, 0), V(.58f, .26f, .24f));
  c = smin(c, ell(p, V(.40f, .02f, 0), V(.27f, .27f, .25f)), .12f);
  c = smin(c, ell(p, V(-.42f, .05f, 0), V(.28f, .27f, .26f)), .12f);
  for (i = -1; i <= 1; i += 2) {
    c = smin(c, ell(p, V(.40f, -.04f, .11f * i), V(.15f, .19f, .09f)), .06f);
    c = smin(c, ell(p, V(-.44f, -.02f, .11f * i), V(.19f, .23f, .10f)), .07f);
  }
  // encolure et tête
  c = smin(c, cone(p, V(.50f, .10f, 0), V(.84f, .60f, 0), .19f, .095f), .10f);
  float tete = cone(p, V(.86f, .62f, 0), V(1.10f, .37f, 0), .102f, .07f);
  tete = smin(tete, ell(p, V(.88f, .58f, 0), V(.10f, .095f, .082f)), .04f);
  c = smin(c, tete, .05f);
  for (i = -1; i <= 1; i += 2) c = smin(c, cone(p, V(.84f, .69f, .04f * i), V(.83f, .80f, .05f * i), .024f, .006f), .015f);
  // jambes
  float j = 1e9f;
  for (i = 0; i < 4; i++) { v3 *q = JP + i * 5; j = fminf(j, jambe(p, q[0], q[1], q[2], q[3], i < 2 ? .082f : .092f, .056f, .041f)); }
  c = smin(c, j, .07f);
  m = c; mt = M_ROBE;
  // nez plus sombre
  if (mt == M_ROBE && len(sub(p, V(1.07f, .38f, 0))) < .085f) mt = M_NEZ;
  // sabots
  for (i = 0; i < 4; i++) { v3 *q = JP + i * 5; d = sabot(p, q[3], q[4]); if (d < m) { m = d; mt = M_SABOT; } }
  // crinière (aplatie sur les côtés) et toupet
  v3 pc = V(p.x, p.y, p.z * 1.7f);
  d = cone(pc, V(.50f, .31f, 0), V(.83f, .73f, 0), .075f, .045f); d /= 1.7f; d -= .0f;
  float t; coneT(p, V(.52f, .30f, 0), V(.83f, .71f, 0), &t);
  d = fminf(d, cone(p, V(.86f, .70f, 0), V(.93f, .64f, 0), .03f, .018f));
  if (d < m) { m = d; mt = M_CRIN; }
  // queue
  d = cone(p, V(-.64f, .14f, 0), V(-.84f, .04f, 0), .065f, .06f);
  d = smin(d, cone(p, V(-.84f, .04f, 0), V(-.93f, -.34f, 0), .06f, .03f), .03f);
  if (d < m) { m = d; mt = M_CRIN; }
  // tapis de selle : coque qui épouse le corps, sur une bande, retombant sur les flancs
  float corps = ell(p, V(0, 0, 0), V(.58f, .26f, .24f));
  float coque = fabsf(corps - .014f) - .012f;
  float bande = fmaxf(fabsf(p.x - .02f) - .17f, -(p.y + .11f));
  d = fmaxf(coque, bande);
  if (d < m) { m = d; mt = (p.y < -.075f || fabsf(p.x - .02f) > .155f) ? M_GALON : M_TAPIS; }
  // selle de cuir : siège, troussequin, pommeau
  d = ell(p, V(.02f, .262f, 0), V(.14f, .045f, .15f));
  d = smin(d, ell(p, V(-.11f, .29f, 0), V(.045f, .06f, .12f)), .03f);
  d = smin(d, ell(p, V(.15f, .285f, 0), V(.04f, .05f, .07f)), .03f);
  if (d < m) { m = d; mt = M_CUIR; }
  // yeux
  for (i = -1; i <= 1; i += 2) { d = len(sub(p, V(.925f, .60f, .068f * i))) - .02f; if (d < m) { m = d; mt = M_OEIL; } }
  // bride dorée : bande autour du chanfrein + montant
  {
    v3 a = V(.86f, .62f, 0), b = V(1.09f, .37f, 0), ba = sub(b, a); float h = dot(sub(p, a), ba) / dot(ba, ba);
    float r = len(sub(sub(p, a), mul(ba, clampf(h, 0, 1))));
    if (fabsf(h - .62f) < .045f && r < .085f) { d = r - .075f; if (d < m + .006f) { m = fminf(m, d); mt = M_BRIDE; } }
  }
  // cavalier assis derrière le mât, mains sur le mât, jambes de part et d'autre du cheval
  if (CAV) {
    float s = CAV == 1 ? .98f : 1.16f, d2;
    v3 o = V(-.1f, .30f, 0);
    #define P(x, y, z) add(o, V((x) * s, (y) * s, (z) * s))
    // bassin et jambes (pantalon), bottes
    d2 = ell(p, P(0, .04f, 0), V(.095f * s, .07f * s, .12f * s));
    for (i = -1; i <= 1; i += 2) {
      v3 hanche = P(.01f, .02f, .09f * i), genou = add(P(.13f, -.05f, 0), V(0, 0, .25f * i)), pied = add(P(.12f, -.27f, 0), V(0, 0, .26f * i));
      d2 = smin(d2, cone(p, hanche, genou, .055f * s, .045f * s), .03f);
      d2 = smin(d2, cone(p, genou, pied, .043f * s, .036f * s), .02f);
    }
    if (d2 < m) { m = d2; mt = M_PANT; }
    for (i = -1; i <= 1; i += 2) { v3 pied = add(P(.12f, -.27f, 0), V(0, 0, .26f * i)); d2 = ell(p, add(pied, V(.035f * s, -.01f, 0)), V(.06f * s, .032f * s, .035f * s)); if (d2 < m) { m = d2; mt = M_BOTTE; } }
    // buste (manteau), bras jusqu'au mât
    d2 = cone(p, P(0, .06f, 0), P(.03f, .30f, 0), .10f * s, .088f * s);
    d2 = smin(d2, ell(p, P(.03f, .27f, 0), V(.07f * s, .06f * s, .11f * s)), .04f);
    for (i = -1; i <= 1; i += 2) {
      v3 epaule = P(.03f, .27f, .095f * i), coude = P(.08f, .15f, .10f * i), main = V(.0f, o.y + .19f * s, .045f * i);
      d2 = smin(d2, cone(p, epaule, coude, .037f * s, .032f * s), .02f);
      d2 = smin(d2, cone(p, coude, main, .032f * s, .028f * s), .02f);
    }
    if (d2 < m) { m = d2; mt = M_MANTEAU; }
    for (i = -1; i <= 1; i += 2) { d2 = len(sub(p, V(.0f, o.y + .19f * s, .045f * i))) - .03f * s; if (d2 < m) { m = d2; mt = M_PEAU; } }
    // cou et tête
    v3 tc = P(.05f, .43f, 0);
    d2 = cone(p, P(.04f, .31f, 0), P(.05f, .38f, 0), .035f * s, .032f * s);
    d2 = smin(d2, ell(p, tc, V(.068f * s, .075f * s, .065f * s)), .02f);
    d2 = smin(d2, len(sub(p, add(tc, V(.065f * s, -.005f, 0)))) - .014f * s, .01f); // nez
    if (d2 < m) { m = d2; mt = M_PEAU; }
    if (CAV == 1) { // bonnet à pompon
      d2 = fmaxf(ell(p, add(tc, V(-.004f, .012f * s, 0)), V(.074f * s, .07f * s, .072f * s)), -(p.y - (tc.y + .005f * s)));
      if (d2 < m) { m = d2; mt = M_BONNET; }
      d2 = len(sub(p, add(tc, V(-.01f, .085f * s, 0)))) - .028f * s; if (d2 < m) { m = d2; mt = M_POMPON; }
      d2 = ell(p, P(.04f, .33f, 0), V(.05f * s, .03f * s, .085f * s)); if (d2 < m) { m = d2; mt = M_POMPON; } // écharpe
    } else if (CAV == 2) { // cheveux longs
      d2 = ell(p, add(tc, V(-.02f * s, .01f * s, 0)), V(.074f * s, .08f * s, .072f * s));
      d2 = fmaxf(d2, -(dot(sub(p, tc), nrm(V(.9f, -.25f, 0))) - .02f * s));
      d2 = smin(d2, cone(p, add(tc, V(-.05f * s, 0, 0)), add(tc, V(-.07f * s, -.13f * s, 0)), .05f * s, .04f * s), .02f);
      if (d2 < m) { m = d2; mt = M_CHEVEUX; }
    } else { // casquette plate
      d2 = fmaxf(ell(p, add(tc, V(0, .02f * s, 0)), V(.078f * s, .06f * s, .074f * s)), -(p.y - (tc.y + .02f * s)));
      d2 = fminf(d2, fmaxf(ell(p, add(tc, V(.06f * s, .028f * s, 0)), V(.05f * s, .012f * s, .06f * s)), -(p.x - tc.x)));
      if (d2 < m) { m = d2; mt = M_BONNET; }
    }
    // yeux
    for (i = -1; i <= 1; i += 2) { d2 = len(sub(p, add(tc, V(.055f * s, .012f * s, .028f * s * i)))) - .009f * s; if (d2 < m) { m = d2; mt = M_OEIL; } }
    #undef P
  }
  // mât de laiton
  d = sqrtf(p.x * p.x + p.z * p.z) - .046f;
  if (d < m) { m = d; mt = M_LAITON; }
  *mat = mt; return m;
}
static float sc(v3 p) { int m; return scene(p, &m); }
int main(int argc, char **argv) {
  int W = atoi(argv[1]), H = atoi(argv[2]), N = atoi(argv[3]); CAV = argc > 4 ? atoi(argv[4]) : 0; const char *pre = argc > 5 ? argv[5] : "f";
  float PU = (float)W / 40.f;            // pixels par unité du jeu (cadre 40 × 72)
  float S = 18.f, PITCH = 7.f * M_PI / 180.f;
  pattes(JP);
  v3 L = nrm(V(-.55f, .70f, .55f));      // lumière : en haut à gauche, devant
  unsigned char *o = malloc((size_t)W * H * 7);
  for (int f = 0; f < N; f++) {
    float a = 2 * M_PI * f / N, ca = cosf(a), sa = sinf(a), cp = cosf(PITCH), sp = sinf(PITCH);
    memset(o, 0, (size_t)W * H * 7);
    #pragma omp parallel for schedule(dynamic, 4)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      float u = (x + .5f) / PU - 20.f, v = (y + .5f) / PU + 60.f;
      float X = u / S, Y = (106.5f - v) / S;
      // caméra (repère monde : x droite, y haut, z vers nous), inclinée vers le bas
      v3 ro = V(X, Y * cp + 3 * sp, -Y * sp + 3 * cp), rd = V(0, -sp, -cp);
      // repère du cheval : rotation inverse autour de y
      v3 o2 = V(ca * ro.x - sa * ro.z, ro.y, sa * ro.x + ca * ro.z), d2 = V(ca * rd.x - sa * rd.z, rd.y, sa * rd.x + ca * rd.z);
      float tt = 1.2f; int hit = 0, mat = 0; v3 p;
      for (int k = 0; k < 140 && tt < 5.f; k++) { p = add(o2, mul(d2, tt)); float d = scene(p, &mat); if (d < .0009f) { hit = 1; break; } tt += d * .9f; }
      if (!hit) continue;
      float e = .0015f;
      v3 n = nrm(V(sc(add(p, V(e, 0, 0))) - sc(sub(p, V(e, 0, 0))), sc(add(p, V(0, e, 0))) - sc(sub(p, V(0, e, 0))), sc(add(p, V(0, 0, e))) - sc(sub(p, V(0, 0, e)))));
      // normale vers le repère monde (pour une lumière fixe par rapport au spectateur)
      v3 nw = V(ca * n.x + sa * n.z, n.y, -sa * n.x + ca * n.z);
      v3 vw = V(0, sp, cp);
      float dif = clampf(dot(nw, L), 0, 1);
      v3 hv = nrm(add(L, vw)); float spe = powf(clampf(dot(nw, hv), 0, 1), mat == M_LAITON || mat == M_BRIDE || mat == M_GALON || mat == M_OEIL ? 40.f : 18.f);
      float ao = 0; for (int s = 1; s <= 5; s++) { float h = .018f * s; ao += (h - sc(add(p, mul(n, h)))) / (float)(1 << s); }
      ao = clampf(1 - 5.f * ao, 0, 1);
      float rim = powf(1 - clampf(dot(nw, vw), 0, 1), 3.f);
      // motif : pommelé (taches douces) en coordonnées du cheval
      float pm = sinf(p.x * 38) * sinf(p.y * 41 + 1.3f) * sinf(p.z * 36 + .7f);
      // laiton torsadé : bandes en hélice
      if (mat == M_LAITON) { float ang = atan2f(p.z, p.x); pm = fmodf(p.y * 14.f + ang / (2 * M_PI) * 2 + 100.f, 1.f); }
      unsigned char *q = o + ((size_t)y * W + x) * 7;
      q[0] = mat; q[1] = (unsigned char)(dif * 255); q[2] = (unsigned char)(spe * 255); q[3] = (unsigned char)(ao * 255);
      q[4] = (unsigned char)(rim * 255); q[5] = (unsigned char)(clampf(pm * .5f + .5f, 0, 1) * 255); q[6] = (unsigned char)(clampf(tt / 5, 0, 1) * 255);
    }
    char nom[64]; sprintf(nom, "%s%02d.raw", pre, f); FILE *F = fopen(nom, "wb"); fwrite(o, 1, (size_t)W * H * 7, F); fclose(F);
  }
  return 0;
}
