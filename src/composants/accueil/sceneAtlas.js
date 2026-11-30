// ═══ LA SCÈNE 3D DE L'ACCUEIL : Atlas, robot assis à son bureau, entouré d'écrans holographiques ═══
// Chargée à la demande par AnimationIntro.jsx (Three.js est lourd : il ne ralentit pas l'ouverture de la page).
// Démarche :
//   1. la scène : un bureau, un clavier lumineux, Atlas fait de formes 3D simples, 5 écrans transparents
//   2. chaque écran est un dessin 2D (canvas) redessiné à chaque image à partir de l'objet st (l'état de l'histoire)
//   3. GSAP fait avancer l'histoire en boucle : Lire → Ranger → Calculer → Afficher.
//      Atlas regarde et touche les écrans (ses bras sont recalculés à chaque image : cinématique inverse à deux os) ;
//      Python range et calcule ; à la fin le dashboard s'avance et Atlas corrige sa phrase (906 → 960, vérifié par Python)
//   4. hors de l'écran, ou si l'onglet est caché, l'animation se met en pause (économie de batterie)
//   5. demarrer() renvoie une fonction qui libère tout (WebGL, minuteries, observateurs)

import * as THREE from 'three'
import gsap from 'gsap'

export function demarrer(boite, { bulle, pastilles, calme }) {
  let idImage = 0, visible = true
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ORANGE = 0xff7a2e, VIOLET = 0x8f6bff;

  // ── Données d'exemple. Total 3 480, note moyenne 4,14, Bouaké 960 = 28 % du total ──
  const LIGNES = [
    ['Abidjan', '2025-01', '412', '4,3'], ['Bouaké', '2025-01', '960', '4,1'], ['Bouaké', '2025-01', '960', '4,1', 'doublon'],
    ['San-Pédro', '2025-02', '735', '4,0'], ['', '2025-02', '—', 'N/A', 'ligne vide'], ['Daloa', '2025-03', '588', '4,4'], ['Man', '2025-03', '785', '3,9'],
  ];
  const VILLES = [['Bouaké', 960], ['Man', 785], ['S.-Pédro', 735], ['Daloa', 588], ['Abidjan', 412]];
  const fr = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  // ── L'état de l'histoire, animé par GSAP ; les écrans se redessinent à partir de lui ──
  const st = { scan: -1, sens: 0, fautes: 0, retire: 0, rangerLignes: 0, somme: 0, calc: 0, dash: 0, barres: 0, corrige: 0, actif: 'fichier', temps: 0 };

  // ── Rendu ──
  const renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 2, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
  boite.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x1a0f30, 5, 11);
  const camera = new THREE.PerspectiveCamera(34, 1.5, 0.1, 50);
  camera.position.set(0, 1.5, 3.55);
  const regardCamera = V(0, 1.22, 0);

  scene.add(new THREE.HemisphereLight(0xcfc2ff, 0x1a1030, 0.35));
  const cle = new THREE.DirectionalLight(0xffffff, 1.0); cle.position.set(2.2, 2.6, 1.6); scene.add(cle);
  const contreV = new THREE.PointLight(VIOLET, 3, 6); contreV.position.set(-1.8, 1.8, -0.8); scene.add(contreV);
  const contreO = new THREE.PointLight(ORANGE, 2.4, 6); contreO.position.set(1.8, 1.4, -0.6); scene.add(contreO);
  const ecranLumiere = new THREE.PointLight(0xb9a2ff, 1.6, 3); ecranLumiere.position.set(0, 1.1, 1.2); scene.add(ecranLumiere);

  // Une texture de halo (pour les lumières qui « brillent »)
  function texHalo(couleur) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, couleur); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }
  const haloO = texHalo('rgba(255,140,70,1)'), haloV = texHalo('rgba(160,125,255,1)');
  const halo = (tex, taille, opacite = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: opacite })); s.scale.set(taille, taille, 1); return s; };

  // ── Matériaux du robot ──
  const coque = new THREE.MeshPhysicalMaterial({ color: 0xcfc8e0, roughness: .32, metalness: .25, clearcoat: 1, clearcoatRoughness: .2 });
  const articulation = new THREE.MeshStandardMaterial({ color: 0x2b2244, roughness: .35, metalness: .7 });
  const visiere = new THREE.MeshPhysicalMaterial({ color: 0x0f0a1c, roughness: .1, metalness: .3, clearcoat: 1 });
  const lumO = new THREE.MeshBasicMaterial({ color: ORANGE });
  const lumV = new THREE.MeshBasicMaterial({ color: 0xa88bff });

  // ── Le décor : bureau, clavier lumineux, siège ──
  const bureau = new THREE.Mesh(new THREE.BoxGeometry(2.6, .07, .9), new THREE.MeshStandardMaterial({ color: 0x1c1430, roughness: .3, metalness: .5 }));
  bureau.position.set(0, .64, .62); scene.add(bureau);
  const liseret = new THREE.Mesh(new THREE.BoxGeometry(2.6, .012, .012), lumO); liseret.position.set(0, .675, 1.07); scene.add(liseret);
  const touches = new THREE.InstancedMesh(new THREE.BoxGeometry(.034, .012, .034), new THREE.MeshBasicMaterial({ color: 0x9d7cff }), 15 * 4);
  { const m = new THREE.Matrix4(); let k = 0; for (let r = 0; r < 4; r++) for (let c = 0; c < 15; c++) { m.makeTranslation(-.32 + c * .046, .684, .66 + r * .046); touches.setMatrixAt(k++, m); } }
  scene.add(touches);
  const clavier = new THREE.Mesh(new THREE.BoxGeometry(.74, .012, .22), new THREE.MeshStandardMaterial({ color: 0x120c22, roughness: .4, metalness: .4 }));
  clavier.position.set(0, .676, .73); scene.add(clavier);
  const halClavier = halo(haloV, 1.1, .35); halClavier.position.set(0, .72, .74); scene.add(halClavier);
  const siege = new THREE.Mesh(new THREE.BoxGeometry(.95, 1.05, .12), new THREE.MeshStandardMaterial({ color: 0x241a3c, roughness: .6, metalness: .2 }));
  siege.position.set(0, 1.0, -.42); siege.rotation.x = -.08; scene.add(siege);

  // ── Atlas ──
  const robot = new THREE.Group(); scene.add(robot);
  const torse = new THREE.Mesh(new THREE.CapsuleGeometry(.27, .32, 8, 24), coque); torse.position.set(0, 1.0, 0); torse.scale.set(1.15, 1, .75); robot.add(torse);
  const plastron = new THREE.Mesh(new THREE.SphereGeometry(.07, 24, 16), lumO); plastron.position.set(0, 1.1, .2); robot.add(plastron);
  const halPlastron = halo(haloO, .45, .8); halPlastron.position.set(0, 1.1, .24); robot.add(halPlastron);
  const bassin = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .06, 6, 16), articulation); bassin.position.set(0, .66, 0); bassin.scale.set(1.2, 1, .8); robot.add(bassin);
  const cou = new THREE.Mesh(new THREE.CylinderGeometry(.065, .08, .16, 16), articulation); cou.position.set(0, 1.42, 0); robot.add(cou);
  const tete = new THREE.Group(); tete.position.set(0, 1.62, .02); robot.add(tete);
  const crane = new THREE.Mesh(new THREE.SphereGeometry(.2, 32, 24), coque); crane.scale.set(.95, 1.12, 1); tete.add(crane);
  const masque = new THREE.Mesh(new THREE.SphereGeometry(.19, 32, 24, Math.PI * .16, Math.PI * .68, Math.PI * .3, Math.PI * .34), visiere);
  masque.rotation.y = 0; masque.position.set(0, -.01, .012); masque.scale.set(.97, 1.08, 1.02); tete.add(masque);
  const yeux = [];
  for (const x of [-.06, .06]) {
    const oeil = new THREE.Mesh(new THREE.CapsuleGeometry(.014, .03, 4, 8), lumO); oeil.rotation.z = Math.PI / 2; oeil.position.set(x, .0, .2); tete.add(oeil); yeux.push(oeil);
    const h = halo(haloO, .14, .9); h.position.set(x, 0, .215); tete.add(h);
  }
  for (const x of [-.19, .19]) {
    const oreille = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .04, 24), articulation); oreille.rotation.z = Math.PI / 2; oreille.position.set(x, 0, 0); tete.add(oreille);
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(.045, .009, 8, 32), lumV); anneau.rotation.y = Math.PI / 2; anneau.position.set(x * 1.12, 0, 0); tete.add(anneau);
    const h = halo(haloV, .22, .7); h.position.set(x * 1.15, 0, 0); tete.add(h);
  }
  // épaules
  const EPAULES = [V(-.36, 1.24, .02), V(.36, 1.24, .02)];
  for (const p of EPAULES) { const e = new THREE.Mesh(new THREE.SphereGeometry(.095, 24, 16), coque); e.position.copy(p); robot.add(e); }
  // bras : segments recalculés à chaque image (cinématique inverse à deux os)
  const L1 = .4, L2 = .4;
  function membre(r, longueur, mat) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, longueur - 2 * r, 6, 16), mat); scene.add(m); return m; }
  const bras = EPAULES.map((S, i) => ({
    S, cote: i ? 1 : -1,
    haut: membre(.058, L1, coque), avant: membre(.05, L2, coque),
    coude: (() => { const m = new THREE.Mesh(new THREE.SphereGeometry(.052, 16, 12), articulation); scene.add(m); return m; })(),
    main: (() => { const m = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), coque); scene.add(m); return m; })(),
    doigt: membre(.016, .1, articulation),
    bout: (() => { const s = halo(haloO, .12, .9); scene.add(s); return s; })(),
    cible: V(i ? .2 : -.2, .72, .72),
  }));
  const HAUT = V(0, 1, 0), tmp = V(0, 0, 0), q = new THREE.Quaternion();
  function placer(m, A, B) { m.position.copy(A).add(B).multiplyScalar(.5); tmp.copy(B).sub(A).normalize(); q.setFromUnitVectors(HAUT, tmp); m.quaternion.copy(q); }
  function dessinerBras(b) {
    const S = b.S, T = b.cible, dir = V(0, 0, 0).copy(T).sub(S);
    let d = Math.min(dir.length(), L1 + L2 - .002); d = Math.max(d, .05); dir.normalize();
    const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    const pole = V(b.cote * .7, -1, -.4); pole.sub(V(0, 0, 0).copy(dir).multiplyScalar(pole.dot(dir))).normalize();
    const E = V(0, 0, 0).copy(S).addScaledVector(dir, x).addScaledVector(pole, h);
    const H = V(0, 0, 0).copy(S).addScaledVector(dir, d);
    placer(b.haut, S, E); placer(b.avant, E, H); b.coude.position.copy(E); b.main.position.copy(H);
    const av = V(0, 0, 0).copy(H).sub(E).normalize(); const F = V(0, 0, 0).copy(H).addScaledVector(av, .1);
    placer(b.doigt, H, F); b.bout.position.copy(F);
  }

  // ── Les écrans holographiques (une texture dessinée en 2D pour chacun) ──
  function creerEcran(nom, l, h, pos, rotY, px = 512) {
    const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / l);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.position.copy(pos); m.rotation.y = rotY; scene.add(m);
    const lueur = halo(haloV, Math.max(l, h) * 1.6, .18); lueur.position.copy(pos); lueur.position.z -= .05; scene.add(lueur);
    return { nom, c, x: c.getContext('2d'), tex, m, lueur, l, h, base: pos.clone(), rotY };
  }
  const E = {
    fichier: creerEcran('fichier', .9, .6, V(-.9, 1.7, .32), .55),
    sens: creerEcran('sens', .74, .42, V(.92, 1.06, .44), -.55),
    ranger: creerEcran('ranger', .76, .44, V(-.92, 1.06, .44), .55),
    calcul: creerEcran('calcul', .84, .54, V(.9, 1.7, .32), -.55),
    dash: creerEcran('dash', .9, .54, V(0, .98, 1.0), 0, 640),
  };
  E.dash.m.rotation.x = -.12;

  // Outils de dessin
  function arrondi(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
  function cadre(e, titre) {
    const { x, c } = e, actif = st.actif === e.nom, w = c.width, h = c.height;
    x.clearRect(0, 0, w, h);
    arrondi(x, 6, 6, w - 12, h - 12, 22); x.fillStyle = e.nom === 'dash' && st.dash > 0 ? `rgba(28,16,52,${.55 + .4 * st.dash})` : (actif ? 'rgba(120,70,40,.32)' : 'rgba(70,50,140,.32)'); x.fill();
    x.save(); x.shadowColor = actif ? '#ff8a3d' : '#9d7cff'; x.shadowBlur = actif ? 22 : 12; x.lineWidth = actif ? 5 : 3;
    x.strokeStyle = actif ? '#ff9a52' : '#a98bff'; x.stroke(); x.restore();
    // lignes de balayage, l'effet hologramme
    x.fillStyle = 'rgba(200,180,255,.05)'; for (let y = 10; y < h - 10; y += 6) x.fillRect(10, y, w - 20, 2);
    x.font = '700 19px ui-monospace, Menlo, monospace'; x.fillStyle = actif ? '#ffb27a' : '#c9b6ff'; x.fillText(titre, 26, 40);
    return { x, w, h };
  }
  const POL = (p, g = 600) => `${g} ${p}px Inter, system-ui, sans-serif`;
  const MONO = (p, g = 500) => `${g} ${p}px ui-monospace, Menlo, monospace`;

  function dessinerFichier() {
    const e = E.fichier, { x, w } = cadre(e, '1 · ventes.csv');
    const cols = [26, 150, 262, 352], entetes = ['ville', 'mois', 'ventes', 'note'];
    x.font = MONO(19, 700); x.fillStyle = '#d9cbff'; entetes.forEach((t, i) => x.fillText(t, cols[i], 78));
    x.fillStyle = 'rgba(200,180,255,.35)'; x.fillRect(22, 88, w - 44, 2);
    let rang = 0;
    LIGNES.forEach((l) => {
      const faute = !!l[4];
      const alpha = faute ? 1 - st.retire : 1;
      const y = 116 + (faute ? rang : rang - (st.retire * (rangAvantFautes(l)))) * 30;
      rang++;
      if (alpha <= .02) return;
      x.globalAlpha = alpha;
      if (faute && st.fautes > 0) { x.fillStyle = `rgba(255,70,60,${.28 * st.fautes})`; arrondi(x, 20, y - 21, w - 40, 28, 8); x.fill(); }
      x.font = MONO(18, faute ? 600 : 500); x.fillStyle = faute && st.fautes > 0 ? '#ff9b8f' : '#f1ebff';
      x.fillText(l[0] || '⎵', cols[0], y); x.fillText(l[1], cols[1], y);
      x.font = MONO(18, 800); x.fillStyle = faute && st.fautes > 0 ? '#ff9b8f' : '#ffb27a'; x.fillText(l[2], cols[2], y);
      x.font = MONO(18, 500); x.fillStyle = faute && st.fautes > 0 ? '#ff9b8f' : '#f1ebff'; x.fillText(l[3], cols[3], y);
      if (faute && st.fautes > .5) { x.font = MONO(14, 700); x.fillStyle = '#ff7d70'; x.fillText('← ' + l[4], cols[3] + 50, y); }
      x.globalAlpha = 1;
    });
    if (st.scan >= 0 && st.scan <= 1) { const sx = 20 + st.scan * (w - 60); const g = x.createLinearGradient(sx - 30, 0, sx + 30, 0); g.addColorStop(0, 'rgba(255,140,70,0)'); g.addColorStop(.5, 'rgba(255,140,70,.55)'); g.addColorStop(1, 'rgba(255,140,70,0)'); x.fillStyle = g; x.fillRect(sx - 30, 60, 60, 260); }
  }
  // combien de lignes fausses se trouvent au-dessus d'une ligne (pour la faire remonter quand elles partent)
  function rangAvantFautes(l) { let n = 0; for (const m of LIGNES) { if (m === l) break; if (m[4]) n++; } return n; }

  function dessinerSens() {
    const e = E.sens, { x } = cadre(e, 'atlas · sens des colonnes');
    const S = [['ville', 'catégorie'], ['mois', 'date'], ['ventes', 'quantité'], ['note', 'mesure sur 5']];
    S.forEach(([a, b], i) => {
      const t = Math.max(0, Math.min(1, st.sens - i)); if (!t) return;
      x.globalAlpha = t; const y = 84 + i * 36;
      x.font = MONO(19, 700); x.fillStyle = '#f1ebff'; x.fillText(a, 30, y);
      x.font = MONO(19, 500); x.fillStyle = '#a98bff'; x.fillText('→', 140, y);
      x.font = POL(20, 700); x.fillStyle = '#ffb27a'; x.fillText(b, 178, y);
      x.globalAlpha = 1;
    });
  }
  function dessinerRanger() {
    const e = E.ranger, { x } = cadre(e, 'python · ranger');
    x.font = MONO(18, 500); x.fillStyle = '#a99bd0'; x.fillText('# retirer les lignes fausses', 26, 80);
    x.font = MONO(19, 700); x.fillStyle = '#c9b6ff'; x.fillText('df.drop_duplicates()', 26, 112); x.fillText('df.dropna(how="all")', 26, 142);
    const r = st.rangerLignes;
    if (r > 0) { x.globalAlpha = Math.min(1, r); x.font = MONO(18, 700); x.fillStyle = '#ff8f82'; x.fillText('− 1 doublon', 26, 182); }
    if (r > 1) { x.globalAlpha = Math.min(1, r - 1); x.fillStyle = '#ff8f82'; x.fillText('− 1 ligne vide', 210, 182); }
    if (r > 2) { x.globalAlpha = Math.min(1, r - 2); x.font = MONO(19, 800); x.fillStyle = '#7fe3a6'; x.fillText('✓ 5 lignes gardées', 26, 214); }
    x.globalAlpha = 1;
  }
  function dessinerCalcul() {
    const e = E.calcul, { x } = cadre(e, 'python + duckdb · calculer');
    const L = [
      () => { x.font = MONO(19, 700); x.fillStyle = '#c9b6ff'; x.fillText('SUM(ventes) =', 26, 92); x.font = '800 30px Sora, system-ui, sans-serif'; x.fillStyle = '#ffa25e'; x.fillText(fr(st.somme), 210, 94); },
      () => { x.font = MONO(19, 700); x.fillStyle = '#c9b6ff'; x.fillText('AVG(note)   =', 26, 136); x.font = '800 30px Sora, system-ui, sans-serif'; x.fillStyle = '#ffa25e'; x.fillText('4,1', 210, 138); },
      () => { x.font = MONO(18, 700); x.fillStyle = '#7fe3a6'; x.fillText('✓ ventes par ville', 26, 180); },
      () => { x.font = MONO(18, 700); x.fillStyle = '#7fe3a6'; x.fillText('✓ ventes par mois', 26, 214); },
    ];
    L.forEach((f, i) => { const t = Math.max(0, Math.min(1, st.calc - i)); if (!t) return; x.globalAlpha = t; f(); x.globalAlpha = 1; });
  }
  function dessinerDash() {
    const e = E.dash, { x, w, h } = cadre(e, '4 · dashboard');
    if (st.dash < 1) {
      x.globalAlpha = 1 - st.dash;
      const phase = (st.temps * .6) % 1;
      for (let i = 0; i < 3; i++) { arrondi(x, 30 + i * 200, 70, 180, 260, 16); x.fillStyle = `rgba(185,160,255,${.12 + .1 * Math.abs(Math.sin((phase + i * .2) * Math.PI))})`; x.fill(); }
      x.font = MONO(18, 600); x.fillStyle = '#b9a9e6'; x.fillText('en attente des calculs…', w / 2 - 120, h - 26);
      x.globalAlpha = 1;
    }
    if (st.dash <= 0) return;
    x.globalAlpha = st.dash;
    // chiffres clés
    [['3 480', 'ventes au total'], ['4,1', 'note moyenne /5']].forEach(([v, t], i) => {
      const X = 28 + i * 200; arrondi(x, X, 62, 184, 84, 14); x.fillStyle = 'rgba(255,255,255,.08)'; x.fill();
      x.font = '800 38px Sora, system-ui, sans-serif'; x.fillStyle = '#ffa25e'; x.fillText(v, X + 16, 108); x.font = POL(15, 500); x.fillStyle = '#d9cbff'; x.fillText(t, X + 16, 132);
    });
    // ventes par ville
    arrondi(x, 428, 62, 184, 196, 14); x.fillStyle = 'rgba(255,255,255,.08)'; x.fill();
    x.font = POL(14, 600); x.fillStyle = '#d9cbff'; x.fillText('Ventes par ville', 442, 84);
    VILLES.forEach(([n, v], i) => { const bh = 130 * v / 960 * st.barres; x.fillStyle = i ? '#ff8a3d' : '#a98bff'; arrondi(x, 442 + i * 33, 232 - bh, 24, Math.max(bh, 1), 4); x.fill(); x.font = MONO(10, 500); x.fillStyle = '#b9a9e6'; x.fillText(n.slice(0, 5), 440 + i * 33, 250); });
    // ventes par mois
    arrondi(x, 28, 160, 384, 98, 14); x.fillStyle = 'rgba(255,255,255,.08)'; x.fill();
    x.font = POL(14, 600); x.fillStyle = '#d9cbff'; x.fillText('Ventes par mois', 42, 182);
    const pts = [[60, 1372, 'janv.'], [210, 735, 'févr.'], [360, 1373, 'mars']].map(([px, v, m]) => [px, 238 - 50 * v / 1373 * st.barres, m]);
    x.strokeStyle = '#a98bff'; x.lineWidth = 4; x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke();
    pts.forEach(([px, py, m]) => { x.fillStyle = '#ffa25e'; x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill(); x.font = MONO(12, 500); x.fillStyle = '#b9a9e6'; x.fillText(m, px - 16, 252); });
    // la phrase d'Atlas
    arrondi(x, 28, 272, 584, 70, 14); x.fillStyle = 'rgba(255,255,255,.1)'; x.fill();
    x.font = MONO(13, 700); x.fillStyle = '#c9b6ff'; x.fillText('ATLAS EXPLIQUE', 44, 296);
    x.font = POL(20, 500); x.fillStyle = '#f6f1ff'; const debut = 'Bouaké vend le plus : '; x.fillText(debut, 44, 326);
    const xn = 44 + x.measureText(debut).width;
    x.font = POL(22, 800);
    const n = st.corrige < .5 ? '906' : '960';
    x.fillStyle = st.corrige < .5 ? '#ff7d70' : '#ffa25e'; x.fillText(n, xn, 327);
    const wn = x.measureText(n).width;
    if (st.corrige < .5) { x.strokeStyle = '#ff7d70'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= wn; i += 6) x.lineTo(xn + i, 333 + (i / 6 % 2 ? 3 : 0)); x.stroke(); }
    x.font = POL(20, 500); x.fillStyle = '#f6f1ff'; x.fillText(' ventes, soit 28 % du total.', xn + wn, 326);
    if (st.corrige > .5) { x.globalAlpha = st.dash * Math.min(1, (st.corrige - .5) * 2); x.font = MONO(15, 800); x.fillStyle = '#7fe3a6'; x.fillText('✓ vérifié', 512, 296); }
    x.globalAlpha = 1;
  }

  // ── Particules qui flottent ──
  const nb = 140, pos = new Float32Array(nb * 3);
  for (let i = 0; i < nb; i++) { pos[i * 3] = (Math.random() - .5) * 4.5; pos[i * 3 + 1] = Math.random() * 2.6; pos[i * 3 + 2] = (Math.random() - .5) * 2.5; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const poussiere = new THREE.Points(geo, new THREE.PointsMaterial({ size: .035, map: haloV, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .7 }));
  scene.add(poussiere);

  // Une onde quand Atlas touche un écran
  const onde = new THREE.Mesh(new THREE.RingGeometry(.03, .045, 32), new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(onde);

  // Le regard d'Atlas (point regardé) et des positions utiles
  const vue = V(0, 1.05, 1);
  function surEcran(e, u, v, avance = .03) { const p = V((u - .5) * e.l, (.5 - v) * e.h, avance); return e.m.localToWorld(p); }

  // ── Taille ──
  function redimensionner() { const w = boite.clientWidth, h = boite.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1.2 ? 42 : 34; camera.updateProjectionMatrix(); }
  const ro = new ResizeObserver(redimensionner); ro.observe(boite); redimensionner();

  // ── La boucle d'image ──
  const horloge = new THREE.Clock();
  function image() {
    const t = horloge.getElapsedTime(); st.temps = t;
    // ambiance
    camera.position.x = Math.sin(t * .25) * .22; camera.position.y = 1.5 + Math.sin(t * .31) * .04; camera.lookAt(regardCamera);
    for (const k in E) { const e = E[k]; if (k !== 'dash') { e.m.position.y = e.base.y + Math.sin(t * 1.1 + e.base.x * 3) * .02; e.lueur.position.y = e.m.position.y; } }
    E.dash.lueur.position.copy(E.dash.m.position); E.dash.lueur.position.z -= .05;
    poussiere.rotation.y = t * .03;
    const clign = (t % 3.4) < .1 ? .15 : 1; yeux.forEach((o) => { o.scale.x = clign; });
    halPlastron.material.opacity = .55 + .3 * Math.sin(t * 2.2);
    // la tête suit le regard
    const tp = V(0, 0, 0); tete.getWorldPosition(tp);
    const cibleY = Math.atan2(vue.x - tp.x, vue.z - tp.z), cibleX = -Math.atan2(vue.y - tp.y, Math.hypot(vue.x - tp.x, vue.z - tp.z));
    tete.rotation.y += (cibleY * .75 - tete.rotation.y) * .08; tete.rotation.x += (cibleX * .6 - tete.rotation.x) * .08;
    torse.rotation.y = tete.rotation.y * .25;
    // la main au repos tape sur le clavier
    bras.forEach((b) => { if (b.repos) b.cible.y = .72 + Math.max(0, Math.sin(t * 9 + b.cote)) * .03; dessinerBras(b); });
    dessinerFichier(); dessinerSens(); dessinerRanger(); dessinerCalcul(); dessinerDash();
    for (const k in E) E[k].tex.needsUpdate = true;
    renderer.render(scene, camera);
    if (!calme && visible) idImage = requestAnimationFrame(image);
  }

  // ── L'histoire ──
  const etape = (k) => () => pastilles.forEach((p, i) => p.classList.toggle('on', i === k));
  const dire = (h) => () => { bulle.innerHTML = h; };
  const activer = (n) => () => { st.actif = n; };
  const [brasG, brasD] = bras; brasG.repos = true; brasD.repos = true;
  const REPOS_G = V(-.2, .72, .72), REPOS_D = V(.2, .72, .72);
  let tl = null;

  function toucher(b, e, u, v) {
    const p = surEcran(e, u, v, .02);
    return () => { onde.position.copy(p); onde.quaternion.copy(e.m.getWorldQuaternion(new THREE.Quaternion())); gsap.fromTo(onde.scale, { x: .5, y: .5, z: .5 }, { x: 3.2, y: 3.2, z: 3.2, duration: .6 }); gsap.fromTo(onde.material, { opacity: 1 }, { opacity: 0, duration: .6 }); };
  }
  function tendre(b, e, u, v, pos) { const p = surEcran(e, u, v, .03); tl.call(() => { b.repos = false; }, null, pos).to(b.cible, { x: p.x, y: p.y, z: p.z, duration: .8, ease: 'power2.inOut' }, '<'); }
  function reposer(b, pos) { const R = b === brasG ? REPOS_G : REPOS_D; tl.to(b.cible, { x: R.x, y: R.y, z: R.z, duration: .7, ease: 'power2.inOut', onComplete: () => { b.repos = true; } }, pos); }
  function regarder(e, u = .5, v = .5, pos) { const p = surEcran(e, u, v, 0); tl.to(vue, { x: p.x, y: p.y, z: p.z, duration: .6, ease: 'power2.inOut' }, pos); }

  if (calme) {
    Object.assign(st, { sens: 4, retire: 1, rangerLignes: 3, somme: 3480, calc: 4, dash: 1, barres: 1, corrige: 1, actif: 'dash' });
    E.dash.m.position.set(0, 1.2, 1.5); E.dash.m.scale.setScalar(1.08); E.dash.m.material.blending = THREE.NormalBlending;
    bulle.innerHTML = 'Voici le dashboard. <b>Posez-moi vos questions.</b>';
    image();
  } else {
    tl = gsap.timeline({ repeat: -1, repeatDelay: .6, defaults: { ease: 'power2.inOut' } });
    tl.call(() => {
        Object.assign(st, { scan: -1, sens: 0, fautes: 0, retire: 0, rangerLignes: 0, somme: 0, calc: 0, dash: 0, barres: 0, corrige: 0 });
        E.dash.m.position.copy(E.dash.base); E.dash.m.scale.setScalar(1); E.dash.m.rotation.x = -.12; E.dash.m.material.blending = THREE.AdditiveBlending; E.dash.m.material.needsUpdate = true;
      })
      .call(etape(0)).call(activer('fichier')).call(dire('Je lis le fichier, colonne par colonne…'));
    // 1. LIRE
    regarder(E.fichier, .3, .5);
    tl.to(st, { scan: 0, duration: .01 }).to(st, { scan: 1, duration: 2, ease: 'none' });
    regarder(E.fichier, .8, .5, '<');
    tl.set(st, { scan: -1 })
      .call(activer('sens')).call(dire('Je note <b>le sens</b> de chaque colonne.'));
    regarder(E.sens, .5, .5);
    tendre(brasD, E.sens, .12, .5, '<');
    tl.call(toucher(brasD, E.sens, .1, .5)).to(st, { sens: 4, duration: 1.6, ease: 'none' });
    reposer(brasD);
    tl.call(activer('fichier')).call(dire('Attention : <b>un doublon</b> et <b>une ligne vide</b>.'));
    regarder(E.fichier, .5, .55, '<');
    tendre(brasG, E.fichier, .86, .55, '<');
    tl.call(toucher(brasG, E.fichier, .86, .55)).to(st, { fautes: 1, duration: .5 }).to({}, { duration: .8 })
    // 2. RANGER
      .call(etape(1)).call(activer('ranger')).call(dire('Je confie le ménage à <b>Python</b>.'));
    regarder(E.ranger, .5, .5);
    tendre(brasG, E.ranger, .88, .4, '<');
    tl.call(toucher(brasG, E.ranger, .88, .4))
      .to(st, { retire: 1, duration: .9 })
      .to(st, { rangerLignes: 3, duration: 1.2, ease: 'none' }, '<0.2')
      .to({}, { duration: .6 });
    reposer(brasG);
    // 3. CALCULER
    tl.call(etape(2)).call(activer('calcul')).call(dire('<b>Python</b> fait le calcul exact. Moi, je ne calcule jamais.'));
    regarder(E.calcul, .5, .5, '<');
    tendre(brasD, E.calcul, .12, .45, '<');
    tl.call(toucher(brasD, E.calcul, .12, .45))
      .to(st, { calc: 1, duration: .3 })
      .to(st, { somme: 3480, duration: 1.1, ease: 'power1.out' })
      .to(st, { calc: 4, duration: 1.2, ease: 'none' })
      .to({}, { duration: .4 });
    reposer(brasD);
    // 4. AFFICHER : le dashboard s'avance devant Atlas ; il relit sa phrase et corrige le nombre
    tl.call(etape(3)).call(activer('dash')).call(dire('Je prépare le dashboard…'));
    regarder(E.dash, .5, .5, '<');
    tl.call(() => { E.dash.m.material.blending = THREE.NormalBlending; E.dash.m.material.needsUpdate = true; }, null, '<')
      .to(E.dash.m.position, { y: 1.2, z: 1.5, duration: 1.1, ease: 'power3.inOut' }, '<')
      .to(E.dash.m.scale, { x: 1.08, y: 1.08, z: 1.08, duration: 1.1, ease: 'power3.inOut' }, '<')
      .to(E.dash.m.rotation, { x: -.04, duration: 1.1 }, '<')
      .to(st, { dash: 1, duration: .6 }, '<0.4')
      .to(st, { barres: 1, duration: 1, ease: 'power2.out' })
      .call(dire('Je relis ma phrase… <b>906</b> ? Ce n’est pas le bon nombre.'));
    regarder(E.dash, .3, .86);
    tendre(brasD, E.dash, .36, .86, '<');
    tl.call(toucher(brasD, E.dash, .36, .86))
      .to(st, { corrige: 1, duration: .5 })
      .call(dire('Corrigé : <b>960 ventes</b>, vérifié par Python.'))
      .to({}, { duration: 1.4 });
    reposer(brasD);
    tl.call(dire('Voici le dashboard. <b>Posez-moi vos questions.</b>'));
    regarder(E.dash, .5, .4, '<');
    tl.to({}, { duration: 2.6 })
      .to(st, { dash: 0, barres: 0, duration: .5 })
      .to(E.dash.m.position, { y: E.dash.base.y, z: E.dash.base.z, duration: .6 }, '<')
      .to(E.dash.m.scale, { x: 1, y: 1, z: 1, duration: .6 }, '<');
    idImage = requestAnimationFrame(image);
  }

  // 4. Pause hors de l'écran ou onglet caché
  let enVue = true
  function actualiser() {
    const avant = visible; visible = enVue && !document.hidden
    if (tl) tl.paused(!visible)
    if (visible && !avant && !calme) idImage = requestAnimationFrame(image)
  }
  const io = new IntersectionObserver(([e]) => { enVue = e.isIntersecting; actualiser() })
  io.observe(boite)
  const onglet = () => actualiser()
  document.addEventListener('visibilitychange', onglet)

  // 5. Tout libérer quand la page d'accueil se ferme
  return () => {
    cancelAnimationFrame(idImage); visible = false
    if (tl) tl.kill()
    gsap.killTweensOf([st, vue, onde.scale, onde.material, ...bras.map((b) => b.cible), E.dash.m.position, E.dash.m.scale, E.dash.m.rotation])
    io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onglet)
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose() } })
    renderer.dispose(); renderer.domElement.remove()
  }
}
