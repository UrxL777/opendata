// ═══ LE CARROUSEL 3D (accueil, Données, Dashboards) ═══
// Les cartes sont posées en éventail dans l'espace : celle du milieu devant, les autres inclinées sur les côtés.
// On le fait glisser au doigt ou à la souris : il garde son élan, puis s'arrête sur une carte (comme les menus d'un téléphone).
// Démarche :
//   1. rendre() place chaque carte selon son écart avec la position courante (pos)
//   2. aller() fait glisser doucement la position jusqu'à une carte
//   3. glisser au doigt/à la souris, molette horizontale, flèches du clavier et boutons ‹ ›
//   4. un clic sur une carte l'ouvre. En 3D, le navigateur ne sait pas toujours quelle carte est sous la souris :
//      on la retrouve à partir de la position du clic.

import { useEffect, useRef, useState } from 'react'

const calme = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Carrousel3D({ elements, rendreCarte, onOuvrir, largeur = 260, hauteur = 440, legende, etiquette = 'Carrousel' }) {
  const cadre = useRef(null)
  const cartes = useRef([])
  const etat = useRef({ pos: 0, cible: 0, anim: 0, bouge: false })
  const [actif, setActif] = useState(0)
  const N = elements.length

  useEffect(() => {
    const cf = cadre.current
    if (!cf || !N) return
    const e = etat.current
    const ecart = () => Math.min(largeur * 0.66, cf.clientWidth / 4.2)
    const borne = (v) => Math.max(0, Math.min(N - 1, v))

    // 1. Placer chaque carte dans l'espace
    function rendre() {
      const d = ecart()
      cartes.current.forEach((carte, i) => {
        if (!carte) return
        const o = i - e.pos, a = Math.abs(o)
        carte.style.transform = `translate(-50%, -50%) translateX(${o * d}px) translateZ(${-a * 150}px) rotateY(${Math.max(-60, Math.min(60, -o * 40))}deg)`
        carte.style.zIndex = String(1000 - Math.round(a * 10))
        carte.style.opacity = String(a > 3.6 ? 0 : 1 - a * 0.16)
        carte.style.pointerEvents = a > 3.6 ? 'none' : ''
        carte.classList.toggle('centre', a < 0.5)
      })
      setActif(Math.round(e.pos))
    }
    // 2. Glisser doucement jusqu'à une carte
    function aller(t) {
      e.cible = borne(Math.round(t))
      cancelAnimationFrame(e.anim)
      const pas = () => {
        e.pos += (e.cible - e.pos) * (calme() ? 1 : 0.16)
        if (Math.abs(e.cible - e.pos) < 0.002) e.pos = e.cible
        rendre()
        if (e.pos !== e.cible) e.anim = requestAnimationFrame(pas)
      }
      pas()
    }
    e.aller = aller

    // 3. Glisser au doigt ou à la souris, avec élan
    let x0 = 0, pos0 = 0, appuye = false, histo = []
    const bas = (ev) => { appuye = true; e.bouge = false; x0 = ev.clientX; pos0 = e.pos; histo = [[ev.clientX, performance.now()]]; cancelAnimationFrame(e.anim) }
    const deplacer = (ev) => {
      if (!appuye) return
      const dx = ev.clientX - x0
      if (Math.abs(dx) > 5 && !e.bouge) { e.bouge = true; cf.classList.add('glisse') }
      if (!e.bouge) return
      let p = pos0 - dx / ecart()
      if (p < 0) p *= 0.35
      if (p > N - 1) p = N - 1 + (p - N + 1) * 0.35
      e.pos = p; rendre()
      histo.push([ev.clientX, performance.now()]); if (histo.length > 6) histo.shift()
    }
    const haut = () => {
      if (!appuye) return
      appuye = false; cf.classList.remove('glisse')
      if (!e.bouge) return
      const [a, b] = [histo[0], histo[histo.length - 1]]
      const vitesse = (b[0] - a[0]) / Math.max(16, b[1] - a[1])   // pixels par milliseconde
      aller(e.pos - (vitesse * 260) / ecart())
    }
    // 4. Un clic ouvre la carte qui se trouve sous la souris
    const clic = (ev) => {
      if (e.bouge) return
      const r = cf.getBoundingClientRect(), dx = ev.clientX - (r.left + r.width / 2), k = Math.round(e.pos), demi = largeur / 2
      const i = Math.abs(dx) <= demi ? k : borne(k + Math.sign(dx) * (1 + Math.floor((Math.abs(dx) - demi) / (ecart() * 0.55))))
      onOuvrir?.(i)
    }
    // Molette horizontale (pavé tactile) et clavier
    let accu = 0, dernier = 0
    const molette = (ev) => {
      const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.shiftKey ? ev.deltaY : 0
      if (!d) return
      ev.preventDefault(); accu += d
      const t = performance.now()
      if (Math.abs(accu) > 40 && t - dernier > 120) { aller(e.cible + Math.sign(accu)); accu = 0; dernier = t }
    }
    const clavier = (ev) => {
      if (ev.key === 'ArrowRight') { aller(e.cible + 1); ev.preventDefault() }
      if (ev.key === 'ArrowLeft') { aller(e.cible - 1); ev.preventDefault() }
      if (ev.key === 'Enter') onOuvrir?.(Math.round(e.pos))
    }
    cf.addEventListener('pointerdown', bas)
    window.addEventListener('pointermove', deplacer)
    window.addEventListener('pointerup', haut)
    cf.addEventListener('click', clic)
    cf.addEventListener('wheel', molette, { passive: false })
    cf.addEventListener('keydown', clavier)
    const obs = new ResizeObserver(rendre); obs.observe(cf)
    e.pos = e.cible = Math.min(1, N - 1); rendre()
    return () => {
      cancelAnimationFrame(e.anim); obs.disconnect()
      cf.removeEventListener('pointerdown', bas); window.removeEventListener('pointermove', deplacer); window.removeEventListener('pointerup', haut)
      cf.removeEventListener('click', clic); cf.removeEventListener('wheel', molette); cf.removeEventListener('keydown', clavier)
    }
  }, [N, largeur, onOuvrir])

  if (!N) return null
  return (
    <div>
      <div ref={cadre} className="cf" style={{ height: hauteur }} tabIndex={0} role="listbox" aria-label={`${etiquette} : glissez ou utilisez les flèches`}>
        <div className="cf-scene">
          {elements.map((el, i) => (
            <div key={i} ref={(n) => { cartes.current[i] = n }} className="cf-carte" role="option" aria-selected={i === actif} style={{ width: largeur }}>
              {rendreCarte(el, i)}
            </div>
          ))}
        </div>
      </div>
      <div className="cf-bas">
        <button type="button" className="cf-fleche" aria-label="Précédent" onClick={() => etat.current.aller?.(etat.current.cible - 1)}>‹</button>
        {N > 1 && (
          <div className="cf-points">
            {elements.map((_, i) => <button key={i} type="button" aria-label={`Carte ${i + 1}`} className={i === actif ? 'on' : ''} onClick={() => etat.current.aller?.(i)} />)}
          </div>
        )}
        <button type="button" className="cf-fleche" aria-label="Suivant" onClick={() => etat.current.aller?.(etat.current.cible + 1)}>›</button>
      </div>
      {legende && <p className="cf-legende">{legende}</p>}
    </div>
  )
}
