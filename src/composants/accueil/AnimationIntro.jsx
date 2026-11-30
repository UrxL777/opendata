// ═══ L'ANIMATION DE L'ACCUEIL : Lire → Ranger → Calculer → Afficher (en boucle) ═══
// Elle montre ce que fait OpenData avec un fichier (données d'exemple) :
//   1. LIRE     : une lumière balaie le tableau, colonne par colonne
//   2. RANGER   : la ligne en double et la ligne vide sortent, les autres se resserrent
//   3. CALCULER : les chiffres de la colonne « ventes » glissent vers le moteur de calcul, le total apparaît
//   4. AFFICHER : le dashboard se monte (chiffre clé, barres, courbe, anneau)
// La scène fait 600 × 400 et s'agrandit ou rétrécit avec la place disponible (ResizeObserver).
// Si le visiteur a demandé moins d'animations, seul le dashboard final s'affiche.

import { useEffect, useRef } from 'react'
import gsap from 'gsap'

const LIGNES = [
  { v: ['Abidjan', '2025-01', '412', '4,3'] },
  { v: ['Bouaké', '2025-01', '960', '4,1'] },
  { v: ['Bouaké', '2025-01', '960', '4,1'], faute: 'doublon' },
  { v: ['San-Pédro', '2025-02', '735', '4,0'] },
  { v: ['⎵', '2025-02', '—', 'N/A'], faute: 'ligne vide' },
  { v: ['Daloa', '2025-03', '588', '4,4'] },
  { v: ['Man', '2025-03', '785', '3,9'] },
]
const ETAPES = ['1 · Lire', '2 · Ranger', '3 · Calculer', '4 · Afficher']
const BARRES = [['Bouaké', 96], ['Man', 76], ['S.-Pédro', 62], ['Daloa', 46], ['Abidjan', 33]]

export default function AnimationIntro() {
  const boite = useRef(null)
  const scene = useRef(null)

  useEffect(() => {
    const b = boite.current, s = scene.current
    const obs = new ResizeObserver(() => { s.style.transform = `scale(${b.clientWidth / 600})` })
    obs.observe(b)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { s.classList.add('fixe'); return () => obs.disconnect() }

    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(s)
      const lignes = q('.al'), fautives = q('.al.faute'), bonnes = lignes.filter((l) => !l.classList.contains('faute')), jetons = q('.jeton')
      const etapes = q('.anim-etapes span')
      const marquer = (k) => () => etapes.forEach((e, i) => e.classList.toggle('on', i === k))
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2, defaults: { ease: 'power2.inOut' } })
      // remise à zéro au début de chaque tour
      tl.set(q('.tableau'), { autoAlpha: 1, scale: 1 })
        .set(lignes, { x: 0, autoAlpha: 1, y: (i) => i * 34 })
        .set(q('.balayage'), { x: 0, autoAlpha: 0 })
        .set(q('.moteur'), { autoAlpha: 0, scale: 0.6 })
        .set(q('.resultat'), { textContent: 0 })
        .set(jetons, { autoAlpha: 0, scale: 1 })
        .set(q('.tableau-dash'), { autoAlpha: 0, y: 20 })
        .set(q('.ab'), { scaleY: 0 })
        .set(q('.a-courbe'), { strokeDashoffset: 300 })
        .set(q('.a-arc'), { strokeDasharray: '0 220' })
        .set(q('.a-kpi'), { textContent: 0 })
        .call(marquer(0))
      // 1. LIRE
      tl.to(q('.balayage'), { autoAlpha: 1, duration: 0.2 })
        .to(q('.balayage'), { x: 300, duration: 1.6, ease: 'none' })
        .to(q('.balayage'), { autoAlpha: 0, duration: 0.2 })
      // 2. RANGER
        .call(marquer(1))
        .to(fautives, { x: 60, duration: 0.3, stagger: 0.1 })
        .to(fautives, { x: 380, autoAlpha: 0, duration: 0.6, stagger: 0.1, ease: 'power2.in' })
        .to(bonnes, { y: (i) => i * 34, duration: 0.6 }, '-=0.2')
      // 3. CALCULER
        .call(marquer(2))
        .to(q('.moteur'), { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'back.out(1.6)' })
      jetons.forEach((j, i) => {
        tl.set(j, { x: 270, y: 92 + i * 34, autoAlpha: 1 }, `>-${i ? 0.5 : 0}`)
          .to(j, { x: 470, y: 160, scale: 0.6, duration: 0.6, ease: 'power2.in' })
          .to(j, { autoAlpha: 0, duration: 0.1 })
      })
      tl.to(q('.engrenage'), { rotation: '+=360', duration: 1, ease: 'power1.inOut' }, '<-1.2')
        .to(q('.resultat'), { textContent: 3480, duration: 1, snap: { textContent: 1 }, ease: 'power1.out' }, '<0.3')
        .to({}, { duration: 0.6 })
      // 4. AFFICHER
        .call(marquer(3))
        .to([q('.tableau'), q('.moteur')], { autoAlpha: 0, scale: 0.92, duration: 0.5 })
        .to(q('.tableau-dash'), { autoAlpha: 1, y: 0, duration: 0.5 })
        .to(q('.a-kpi'), { textContent: 3480, duration: 1, snap: { textContent: 1 } }, '<0.2')
        .to(q('.ab'), { scaleY: 1, duration: 0.7, stagger: 0.08, ease: 'back.out(1.4)' }, '<')
        .to(q('.a-courbe'), { strokeDashoffset: 0, duration: 1.1, ease: 'none' }, '<0.2')
        .to(q('.a-arc.a1'), { strokeDasharray: '128 220', duration: 0.8 }, '<0.2')
        .to(q('.a-arc.a2'), { strokeDasharray: '62 220', duration: 0.6 }, '>-0.2')
        .to({}, { duration: 2.4 })
    }, s)
    return () => { ctx.revert(); obs.disconnect() }
  }, [])

  return (
    <div ref={boite} className="anim-boite" aria-hidden="true">
      <div ref={scene} className="anim">
        <div className="anim-etapes">{ETAPES.map((e, i) => <span key={e} className={i === 0 ? 'on' : ''}>{e}</span>)}</div>
        <div className="tableau">
          <div className="at"><span>ville</span><span>mois</span><span>ventes</span><span>note</span></div>
          <div className="al-zone">
            {LIGNES.map((l, i) => (
              <div key={i} className={`al${l.faute ? ' faute' : ''}`}>
                {l.v.map((c, k) => <span key={k} className={k === 2 && !l.faute ? 'v' : ''}>{c}</span>)}
                {l.faute && <em>{l.faute}</em>}
              </div>
            ))}
          </div>
          <div className="balayage" />
        </div>
        {LIGNES.filter((l) => !l.faute).map((l) => <span key={l.v[0]} className="jeton">{l.v[2]}</span>)}
        <div className="moteur">
          <svg className="engrenage" viewBox="0 0 100 100"><path fill="#f2edfc" stroke="#6a46c2" strokeWidth="2.5" d="M50 8l6 10 11-4 2 12 12 2-4 11 10 6-10 6 4 11-12 2-2 12-11-4-6 10-6-10-11 4-2-12-12-2 4-11-10-6 10-6-4-11 12-2 2-12 11 4z" /></svg>
          <div className="moteur-texte"><span className="symboles">Σ · x̄ · %</span><b className="resultat">0</b><span>ventes au total</span></div>
        </div>
        <div className="tableau-dash">
          <div className="ad-kpi"><b className="a-kpi">3480</b><span>Ventes au total</span></div>
          <div className="ad-kpi"><b>4,1</b><span>Note moyenne</span></div>
          <div className="ad-panneau ad-courbe"><h4>Ventes par mois</h4><svg viewBox="0 0 220 90"><path className="a-courbe" d="M4 80 L40 64 L76 68 L112 44 L148 38 L184 20 L216 10" fill="none" stroke="#6a46c2" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="300" /></svg></div>
          <div className="ad-panneau ad-barres"><h4>Ventes par ville</h4>
            <div className="barres">{BARRES.map(([n, h]) => <i key={n} className="ab" style={{ height: `${h}%` }} />)}</div>
            <div className="noms">{BARRES.map(([n]) => <span key={n}>{n}</span>)}</div>
          </div>
          <div className="ad-panneau ad-anneau"><h4>Par canal</h4>
            <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="35" fill="none" stroke="#f6f1ec" strokeWidth="16" /><circle className="a-arc a1" cx="50" cy="50" r="35" fill="none" stroke="#e8621b" strokeWidth="16" transform="rotate(-90 50 50)" /><circle className="a-arc a2" cx="50" cy="50" r="35" fill="none" stroke="#6a46c2" strokeWidth="16" strokeDashoffset="-130" transform="rotate(-90 50 50)" /></svg>
          </div>
        </div>
      </div>
    </div>
  )
}
