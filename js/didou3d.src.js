// Le Didou en 3D (Three.js) : marche, se retourne et peint.
// Source de /js/didou3d.js — recompiler avec :
//   npx esbuild didou3d.src.js --bundle --format=esm --minify --outfile=js/didou3d.js
// Le personnage lit les classes de l'élément .didou-anim posées par l'atelier :
//   .marche → il marche, .peint → il peint, .gauche → il va vers la gauche.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Color, DataTexture, RedFormat,
  NearestFilter, MeshToonMaterial, MeshBasicMaterial, BackSide, SphereGeometry, CapsuleGeometry,
  CylinderGeometry, TorusGeometry, LatheGeometry, ConeGeometry, Vector2, Vector3,
  DirectionalLight, AmbientLight, HemisphereLight, CanvasTexture, SRGBColorSpace, RepeatWrapping
} from "three";

const COUL = {
  poil: 0xf1e8dc, rose: 0xf0a2a0, nez: 0xe58a8c, encre: 0x1c1513,
  pull: 0x221d1c, pantalon: 0x8b8e8a, revers: 0x777a76,
  basket: 0xf7f4ef, semelle: 0xbdb9b2, or: 0xd9a53a,
  manche: 0xc46c34, virole: 0xcfcac4, pinceau: 0xc2452f, palette: 0xc99a68
};

// ---------- matériaux : ombrage "dessin animé" à 3 tons + contour noir ----------
const degrade = (() => {
  const t = new DataTexture(new Uint8Array([120, 190, 255]), 3, 1, RedFormat);
  t.minFilter = t.magFilter = NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
const toon = (color, extra = {}) => new MeshToonMaterial({ color, gradientMap: degrade, ...extra });
const matContour = epaisseur => {
  const m = new MeshBasicMaterial({ color: COUL.encre, side: BackSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace("#include <begin_vertex>",
      `vec3 transformed = position + normal * ${epaisseur.toFixed(4)};`);
  };
  return m;
};
const contours = new Map();
// maillage + son contour (coque inversée légèrement gonflée)
function piece(geo, mat, ep = 0.022) {
  const g = new Group();
  const m = new Mesh(geo, mat);
  g.add(m);
  if (ep > 0) {
    if (!contours.has(ep)) contours.set(ep, matContour(ep));
    g.add(new Mesh(geo, contours.get(ep)));
  }
  return g;
}
const sphere = (r, ws = 28, hs = 20) => new SphereGeometry(r, ws, hs);

// ---------- textures dessinées ----------
function texCasquette() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#5c595b"; x.fillRect(0, 0, 256, 256);
  // chevrons (tweed)
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 32; col++) {
      const px = col * 8, py = row * 16, sens = col % 2 ? 1 : -1;
      x.strokeStyle = (row + col) % 3 ? "rgba(40,38,40,.55)" : "rgba(130,126,128,.55)";
      x.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        x.beginPath(); x.moveTo(px, py + k * 4); x.lineTo(px + 8, py + k * 4 + sens * 4); x.stroke();
      }
    }
  }
  // fin carreau rouille
  x.strokeStyle = "rgba(150,90,70,.55)"; x.lineWidth = 2;
  for (let k = 0; k < 256; k += 64) { x.beginPath(); x.moveTo(k + 20, 0); x.lineTo(k + 20, 256); x.stroke(); x.beginPath(); x.moveTo(0, k + 40); x.lineTo(256, k + 40); x.stroke(); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(3, 2);
  return t;
}
// point sur la surface d'une sphère : az = vers sa gauche (+x) depuis l'avant, el = vers le haut (degrés)
const surf = (r, az, el) => {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return new Vector3(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r);
};
const collerSur = (obj, r, az, el, decal = 0) => {
  obj.position.copy(surf(r + decal, az, el));
  obj.lookAt(surf(r * 3, az, el));
  return obj;
};

// ---------- construction du Didou ----------
function construire() {
  const P = {}; // pivots animés
  const racine = new Group();
  const corps = new Group(); racine.add(corps); P.corps = corps;

  const mPoil = toon(COUL.poil), mPull = toon(COUL.pull), mPant = toon(COUL.pantalon);

  // bassin
  const bassin = new Group(); bassin.position.y = 1.0; corps.add(bassin); P.bassin = bassin;
  const ceinture = piece(sphere(1), mPant); ceinture.scale.set(0.5, 0.3, 0.4); bassin.add(ceinture);

  // jambes : cuisse + genou + tibia (pantalon large), revers, baskets
  const lathe = pts => new LatheGeometry(pts.reverse().map(([r, y]) => new Vector2(r, y)), 28);
  const geoCuisse = lathe([[0, 0.06], [0.24, 0.04], [0.28, -0.12], [0.29, -0.38], [0.27, -0.46], [0, -0.48]]);
  const geoTibia = lathe([[0, 0.03], [0.27, 0.0], [0.26, -0.2], [0.22, -0.34], [0.21, -0.39], [0, -0.4]]);
  for (const s of [1, -1]) {
    const hanche = new Group(); hanche.position.set(0.22 * s, 0, 0); bassin.add(hanche);
    hanche.add(piece(geoCuisse, mPant));
    const genou = new Group(); genou.position.y = -0.4; hanche.add(genou);
    genou.add(new Mesh(sphere(0.268), mPant));
    genou.add(piece(geoTibia, mPant));
    const revers = piece(new TorusGeometry(0.2, 0.045, 10, 24), toon(COUL.revers), 0.015);
    revers.rotation.x = Math.PI / 2; revers.position.y = -0.36; genou.add(revers);
    const pied = new Group(); pied.position.y = -0.46; genou.add(pied);
    const basket = piece(sphere(1), toon(COUL.basket)); basket.scale.set(0.2, 0.13, 0.32); basket.position.z = 0.08; pied.add(basket);
    const semelle = piece(new CylinderGeometry(1, 1, 1, 24), toon(COUL.semelle), 0.012);
    semelle.scale.set(0.21, 0.05, 0.33); semelle.position.set(0, -0.1, 0.08); pied.add(semelle);
    P[s > 0 ? "hancheG" : "hancheD"] = hanche;
    P[s > 0 ? "genouG" : "genouD"] = genou;
  }

  // buste : pull noir
  const buste = new Group(); buste.position.y = 0.98; corps.add(buste); P.buste = buste;
  const profilPull = [[0, -0.05], [0.47, -0.02], [0.5, 0.2], [0.49, 0.45], [0.42, 0.7], [0.3, 0.84], [0.2, 0.9], [0, 0.92]].reverse()
    .map(([r, y]) => new Vector2(r, y));
  const pull = piece(new LatheGeometry(profilPull, 32), mPull); pull.scale.z = 0.82; buste.add(pull);
  // chaîne en or
  const chaine = piece(new TorusGeometry(0.24, 0.018, 8, 40), toon(COUL.or, { emissive: 0x3a2400 }), 0);
  chaine.position.set(0, 0.8, 0.05); chaine.rotation.x = Math.PI / 2 - 0.45; chaine.scale.set(1, 0.82, 1); buste.add(chaine);
  // queue pompon
  const queue = piece(sphere(0.17), mPoil); queue.position.set(0, 0.12, -0.47); buste.add(queue);

  // bras : épaule → manche → main
  const bras = s => {
    const epaule = new Group(); epaule.position.set(0.43 * s, 0.68, 0); buste.add(epaule);
    const manche = piece(new CapsuleGeometry(0.125, 0.42, 6, 16), mPull); manche.position.y = -0.3; epaule.add(manche);
    const poignet = new Group(); poignet.position.y = -0.62; epaule.add(poignet);
    const main = piece(sphere(0.14), mPoil); poignet.add(main);
    const pouce = piece(sphere(0.06), mPoil); pouce.position.set(-0.1 * s, 0.04, 0.07); poignet.add(pouce);
    return { epaule, poignet };
  };
  const bD = bras(-1), bG = bras(1);
  P.epauleD = bD.epaule; P.epauleG = bG.epaule; P.poignetD = bD.poignet;

  // pinceau dans la main droite (le long du bras, vers l'avant)
  const pinceau = new Group(); pinceau.position.set(0, -0.02, 0.04); pinceau.rotation.x = 0.1; bD.poignet.add(pinceau);
  const mancheP = piece(new CylinderGeometry(0.03, 0.04, 0.7, 12), toon(COUL.manche), 0.012); mancheP.position.y = -0.18; pinceau.add(mancheP);
  const virole = piece(new CylinderGeometry(0.045, 0.035, 0.1, 12), toon(COUL.virole), 0.012); virole.position.y = -0.56; pinceau.add(virole);
  const poils = piece(new ConeGeometry(0.05, 0.16, 12), toon(COUL.pinceau), 0.012); poils.rotation.x = Math.PI; poils.position.y = -0.69; pinceau.add(poils);
  P.pinceau = pinceau;

  // palette dans la main gauche
  const palette = new Group(); palette.position.set(0.05, -0.08, 0.12); bG.poignet.add(palette);
  const plateau = piece(new CylinderGeometry(0.24, 0.24, 0.035, 32), toon(COUL.palette), 0.014);
  plateau.scale.set(1, 1, 0.75); palette.add(plateau);
  [[0xb8432f, -0.09, -0.07], [0x2a1a14, 0.06, -0.1], [0xf2e8de, -0.11, 0.07], [0xe0b13a, 0.07, 0.05], [0xe0806a, 0.13, -0.01]]
    .forEach(([c, px, pz]) => { const b = piece(sphere(0.045, 12, 8), toon(c), 0); b.scale.y = 0.4; b.position.set(px, 0.03, pz); palette.add(b); });
  palette.rotation.set(-0.35, 0.3, -0.5);
  P.palette = palette;

  // tête
  const cou = new Group(); cou.position.y = 0.88; buste.add(cou); P.cou = cou;
  const tete = new Group(); tete.position.y = 0.5; cou.add(tete); P.tete = tete;
  const R = 0.62;
  const crane = piece(sphere(R, 40, 28), mPoil, 0.026); crane.scale.set(1.06, 0.95, 0.98); tete.add(crane);
  const visage = new Group(); visage.scale.set(1.06, 0.95, 0.98); tete.add(visage);
  const mEncre = toon(COUL.encre);
  const yeux = [];
  for (const s of [1, -1]) {
    const oeil = new Group(); collerSur(oeil, R, 21 * s, -2, -0.01); visage.add(oeil);
    const noir = new Mesh(sphere(1, 16, 12), mEncre); noir.scale.set(0.065, 0.095, 0.035); oeil.add(noir);
    const reflet = new Mesh(sphere(0.022, 8, 6), new MeshBasicMaterial({ color: 0xffffff })); reflet.position.set(0.02 * s - 0.005, 0.035, 0.03); oeil.add(reflet);
    yeux.push(oeil);
    const sourcil = new Mesh(new CapsuleGeometry(0.018, 0.09, 4, 8), mEncre);
    collerSur(sourcil, R, 22 * s, 13, 0.005); sourcil.rotateZ(Math.PI / 2 + 0.25 * s); visage.add(sourcil);
    const joue = new Mesh(sphere(1, 16, 10), new MeshBasicMaterial({ color: COUL.rose })); joue.scale.set(0.11, 0.065, 0.02);
    collerSur(joue, R, 40 * s, -16, -0.004); visage.add(joue);
  }
  P.yeux = yeux;
  const nez = new Mesh(sphere(1, 14, 10), toon(COUL.nez)); nez.scale.set(0.055, 0.04, 0.04); collerSur(nez, R, 0, -12, 0.01); visage.add(nez);
  const bouche = new Mesh(new TorusGeometry(0.055, 0.012, 6, 16, Math.PI), mEncre);
  collerSur(bouche, R, 0, -22, 0.004); bouche.rotateZ(Math.PI); visage.add(bouche);

  // oreilles (sortent de sous la casquette, à l'arrière)
  const oreilles = [];
  for (const s of [1, -1]) {
    const pivot = new Group(); pivot.position.set(0.2 * s, 0.42, -0.16); tete.add(pivot);
    const oreille = piece(new CapsuleGeometry(0.15, 0.62, 8, 20), mPoil, 0.024);
    oreille.scale.set(1, 1, 0.55); oreille.position.y = 0.46; pivot.add(oreille);
    pivot.rotation.set(-0.22, 0, -0.16 * s);
    pivot.userData.base = pivot.rotation.clone();
    oreilles.push(pivot);
  }
  P.oreilles = oreilles;

  // casquette plate en tweed
  const mCasq = toon(0xffffff, { map: texCasquette() });
  const casq = new Group(); casq.position.set(0, 0.36, -0.02); casq.rotation.x = 0.12; tete.add(casq);
  const calotte = piece(sphere(0.69, 40, 20), mCasq, 0.024); calotte.scale.set(1.02, 0.42, 1.08); casq.add(calotte);
  const visiere = piece(new CylinderGeometry(0.44, 0.44, 0.045, 28, 1, false, -Math.PI / 2, Math.PI), mCasq, 0.018);
  visiere.scale.set(1, 1, 0.62); visiere.position.set(0, -0.03, 0.58); visiere.rotation.x = 0.28; casq.add(visiere);
  const bouton = piece(sphere(0.06, 12, 8), mCasq, 0.012); bouton.position.set(0, 0.28, 0.05); casq.add(bouton);

  // tabouret (affiché seulement quand il est assis)
  const tabouret = new Group(); tabouret.visible = false; racine.add(tabouret); P.tabouret = tabouret;
  const bois = toon(0x8a5530);
  const assise = piece(new CylinderGeometry(0.42, 0.4, 0.09, 28), bois, 0.016); assise.position.set(0, 0.27, -0.08); tabouret.add(assise);
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * Math.PI * 2 + 0.5;
    const pied = piece(new CylinderGeometry(0.035, 0.04, 0.3, 8), bois, 0.012);
    pied.position.set(Math.cos(a) * 0.28, 0.13, -0.08 + Math.sin(a) * 0.28); pied.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
    tabouret.add(pied);
  }

  return { racine, P };
}

// ---------- montage dans la page ----------
// options : { assis: true, miroir: true, rot: 1.2, haut: 3.4 }
export function monter(el, opts = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "didou-3d";
  canvas.setAttribute("aria-hidden", "true");
  let rendu;
  try { rendu = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" }); }
  catch (e) { return null; }
  rendu.setClearColor(0x000000, 0);
  rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 2));

  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 1.1));
  scene.add(new HemisphereLight(0xfff3e6, 0x3a2620, 0.5));
  const soleil = new DirectionalLight(0xffffff, 2.1); soleil.position.set(-3, 5, 6); scene.add(soleil);
  const contre = new DirectionalLight(0xffc8a8, 0.8); contre.position.set(4, 2, -3); scene.add(contre);

  const { racine, P } = construire();
  scene.add(racine);
  if (opts.miroir) racine.scale.x = -1;
  if (opts.assis) P.tabouret.visible = true;

  // cadrage : le personnage (≈3,6 unités) remplit la boîte, le sol au bas du canvas
  const camera = new PerspectiveCamera(20, 1, 0.1, 50);
  const HAUT = opts.haut || 3.75, CIBLE_Y = HAUT / 2 - 0.08;
  const dist = (HAUT / 2) / Math.tan(10 * Math.PI / 180);
  camera.position.set(0, CIBLE_Y + 1.6, dist); camera.lookAt(0, CIBLE_Y, 0);

  const sens = el.querySelector(".sens") || el;
  sens.appendChild(canvas);

  const taille = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    rendu.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(taille); ro.observe(canvas); taille();

  let visible = true;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { rootMargin: "200px" });
  io.observe(el);

  // état animé (amortis)
  const s = { recharge: 0, rot: opts.assis ? (opts.rot ?? 1.2) : 0.55, marche: 0, peint: 0, geste: 0, gx: -1.9, gz: 0.2, phase: 0, clign: 3, tClign: 0, saut: 0, oreille: 0, vOreille: 0, bobPrec: 0 };
  const amortir = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  let t0 = performance.now(), temps = 0, premier = true, actif = true;

  const image = now => {
    if (!actif) return;
    requestAnimationFrame(image);
    const dt = Math.min(0.05, (now - t0) / 1000); t0 = now; temps += dt;
    if (!visible || document.hidden) return;

    const force = el.dataset.etat;
    const enMarche = !opts.assis && (force ? force === "marche" : el.classList.contains("marche"));
    // gestes pour changer de toile (assis) : decroche / range / prend / pose
    const GESTES = { decroche: [-1.15, -1.95, 0.1], range: [1.05, -1.1, 0.15], prend: [1.05, -0.75, 0.2], pose: [-1.15, -1.95, 0.1] };
    const geste = GESTES[el.dataset.geste || ""];
    const enPeinture = (opts.assis && !geste && !el.dataset.action) || (!opts.assis && (force ? force === "peint" : el.classList.contains("peint")));
    const aGauche = el.classList.contains("gauche");
    const fini = el.closest(".fini") && !enMarche && !enPeinture;

    // orientation : il se tourne vraiment (3D) vers où il va / vers la toile
    let cibleRot = 0.5;
    if (enMarche) cibleRot = aGauche ? -1.15 : 1.15;
    else if (enPeinture) cibleRot = 1.25;
    else if (fini) cibleRot = 0.15;
    if (opts.assis) cibleRot = opts.rot ?? 1.2;
    if (geste) cibleRot = geste[0];
    if (el.dataset.rot) cibleRot = +el.dataset.rot;
    s.geste = amortir(s.geste, geste ? 1 : 0, 7, dt);
    if (geste) { s.gx = amortir(s.gx, geste[1], 6, dt); s.gz = amortir(s.gz, geste[2], 6, dt); }
    s.rot = amortir(s.rot, cibleRot, 9, dt);
    s.marche = amortir(s.marche, enMarche ? 1 : 0, 10, dt);
    s.peint = amortir(s.peint, enPeinture ? 1 : 0, 8, dt);
    racine.rotation.y = s.rot;

    // marche : jambes, balancier, rebond
    s.phase += dt * (5 + 6 * s.marche) * Math.PI / 2 * 2;
    const ph = s.phase, m = s.marche;
    const bob = Math.abs(Math.sin(ph)) * 0.09 * m;
    P.hancheD.rotation.x = Math.sin(ph) * 0.62 * m;
    P.hancheG.rotation.x = -Math.sin(ph) * 0.62 * m;
    P.genouD.rotation.x = Math.max(0, -Math.sin(ph)) * 0.55 * m;
    P.genouG.rotation.x = Math.max(0, Math.sin(ph)) * 0.55 * m;
    P.corps.position.y = bob;
    if (opts.assis) {
      // assis sur le tabouret : cuisses à l'horizontale, tibias vers le sol, petit tapotement du pied
      P.hancheD.rotation.x = P.hancheG.rotation.x = -1.5;
      P.genouD.rotation.x = 1.5 + Math.max(0, Math.sin(temps * 4)) * 0.08;
      P.genouG.rotation.x = 1.42;
      P.hancheD.rotation.z = 0.08; P.hancheG.rotation.z = -0.08;
      P.corps.position.y = -0.4;
    }
    P.corps.rotation.z = Math.sin(ph) * 0.05 * m;
    P.buste.rotation.y = Math.sin(ph) * 0.12 * m;
    P.buste.rotation.x = 0.08 * m + 0.06 * s.peint;

    // respiration au repos
    const souffle = Math.sin(temps * 2.2) * (1 - m) * 0.012;
    P.buste.scale.set(1 - souffle * 0.5, 1 + souffle, 1 - souffle * 0.5);

    // bras droit : balancier en marchant, coups de pinceau en peignant
    const p = s.peint;
    const coup = Math.sin(temps * 13), coup2 = Math.cos(temps * 6.5);
    P.epauleD.rotation.x = (-Math.sin(ph) * 0.45 * m) * (1 - p) + p * (-1.62 + coup * 0.2);
    P.epauleD.rotation.z = -0.12 * (1 - p) + p * (-0.1 + coup2 * 0.14);
    P.epauleD.rotation.y = p * 0.2;
    P.poignetD.rotation.x = p * (-0.15 + coup * 0.3);
    if (opts.assis && !geste && !el.dataset.action) {
      const cycle = temps % 7, r = cycle > 5.6 ? Math.sin((cycle - 5.6) / 1.4 * Math.PI) : 0;
      s.recharge = r;
      P.epauleD.rotation.x += r * (-0.75 - P.epauleD.rotation.x);
      P.epauleD.rotation.z += r * (0.55 - P.epauleD.rotation.z);
      P.poignetD.rotation.x += r * (0.4 - P.poignetD.rotation.x);
    }
    // bras gauche : tient la palette devant lui
    P.epauleG.rotation.x = -0.55 + Math.sin(ph) * 0.2 * m - 0.1 * p;
    P.epauleG.rotation.z = 0.32 + 0.05 * Math.sin(temps * 1.7);
    // les deux bras tendus pour attraper / porter une toile
    const gg = s.geste;
    if (gg > 0.001) {
      P.epauleD.rotation.x += gg * (s.gx - P.epauleD.rotation.x);
      P.epauleD.rotation.z += gg * (-s.gz - P.epauleD.rotation.z);
      P.epauleD.rotation.y *= 1 - gg;
      P.poignetD.rotation.x += gg * (0.3 - P.poignetD.rotation.x);
      P.epauleG.rotation.x += gg * (s.gx - P.epauleG.rotation.x);
      P.epauleG.rotation.z += gg * (s.gz - P.epauleG.rotation.z);
      P.buste.rotation.x += gg * 0.12;
    }

    // actions des scènes (data-action) : pointe (montre l'écran avec le pinceau), explique (parle avec les mains),
    // salue (coucou), bras (bras en l'air pour sauter), assis-bureau (accoudé)
    const ACT = {
      pointe: () => ({ dx: -1.85 + Math.sin(temps * 2.4) * 0.08, dz: -0.55, gx: -0.5, gz: 0.25 }),
      explique: () => ({ dx: -0.9 + Math.sin(temps * 3.1) * 0.35, dz: -0.35 + Math.sin(temps * 2.3) * 0.15, gx: -0.9 + Math.sin(temps * 2.7 + 1) * 0.35, gz: 0.35 + Math.sin(temps * 1.9) * 0.12 }),
      salue: () => ({ dx: -2.7, dz: -0.35 + Math.sin(temps * 9) * 0.35, gx: -0.4, gz: 0.25 }),
      bras: () => ({ dx: -2.9, dz: -0.3, gx: -2.9, gz: 0.3 }),
      tape: () => ({ dx: -1.2 + Math.max(0, Math.sin(temps * 11)) * 0.15, dz: -0.1, gx: -1.2 + Math.max(0, Math.sin(temps * 11 + 2)) * 0.15, gz: 0.1 })
    };
    const act = ACT[el.dataset.action || ""];
    s.act = amortir(s.act || 0, act ? 1 : 0, 8, dt);
    if (act) s.cible = act();
    if (s.act > 0.001 && s.cible) {
      const a = s.act, c = s.cible;
      P.epauleD.rotation.x += a * (c.dx - P.epauleD.rotation.x);
      P.epauleD.rotation.z += a * (c.dz - P.epauleD.rotation.z);
      P.epauleD.rotation.y *= 1 - a;
      P.poignetD.rotation.x += a * (0.2 - P.poignetD.rotation.x);
      P.epauleG.rotation.x += a * (c.gx - P.epauleG.rotation.x);
      P.epauleG.rotation.z += a * (c.gz - P.epauleG.rotation.z);
    }
    if (el.dataset.objets === "non") { P.pinceau.visible = false; P.palette.visible = false; }
    else { P.pinceau.visible = true; P.palette.visible = el.dataset.palette !== "non"; }

    // tête : regarde la toile quand il peint, petit hochement en marchant
    P.tete.rotation.x = Math.sin(ph * 2) * 0.04 * m + p * 0.06 + Math.sin(temps * 1.3) * 0.02;
    P.tete.rotation.z = Math.sin(temps * 0.9) * 0.04 * (1 - m) + coup * 0.025 * p;
    P.tete.rotation.y = p * 0.15 - s.recharge * 0.5 + (el.dataset.regard ? +el.dataset.regard : 0);
    P.tete.rotation.x += s.recharge * 0.2;

    // oreilles : ressort qui suit le rebond
    const vitesseBob = (bob - s.bobPrec) / Math.max(dt, 1e-3); s.bobPrec = bob;
    s.vOreille += (-s.oreille * 90 - s.vOreille * 9 - vitesseBob * 3) * dt;
    s.oreille += s.vOreille * dt;
    P.oreilles.forEach((o, k) => {
      const b = o.userData.base;
      o.rotation.x = b.x + s.oreille * 0.6 - 0.15 * m + Math.sin(temps * 1.6 + k) * 0.04;
      o.rotation.z = b.z + (k ? -1 : 1) * (Math.sin(temps * 1.2 + k * 2) * 0.05 + s.oreille * 0.3);
    });

    // clignement des yeux
    s.clign -= dt;
    if (s.clign <= 0) { s.tClign = 0.14; s.clign = 2.2 + Math.random() * 2.8; }
    if (s.tClign > 0) s.tClign -= dt;
    const ouvert = s.tClign > 0 ? 0.12 : 1;
    P.yeux.forEach(y => y.scale.y = amortir(y.scale.y, ouvert, 40, dt));

    rendu.render(scene, camera);
    if (premier) { premier = false; el.classList.add("d3"); }
  };
  requestAnimationFrame(image);

  return {
    detruire() { actif = false; ro.disconnect(); io.disconnect(); rendu.dispose(); canvas.remove(); el.classList.remove("d3"); }
  };
}
