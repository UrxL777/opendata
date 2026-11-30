// ═══ UN CHIFFRE QUI COMPTE ═══
// Le chiffre recompte de 0 à sa valeur chaque fois qu'il entre dans l'écran (IntersectionObserver).
// Si le visiteur a demandé moins d'animations (réglage du téléphone ou de l'ordinateur), le chiffre s'affiche directement.

import { useEffect, useRef, useState } from 'react'

export default function CompteurAnime({ valeur, duree = 1300 }) {
  const ref = useRef(null)
  const [affiche, setAffiche] = useState(valeur)

  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { setAffiche(valeur); return }
    let anim = 0
    const compter = () => {
      const t0 = performance.now()
      const pas = (t) => {
        const k = Math.min(1, (t - t0) / duree)
        setAffiche(Math.round(valeur * (1 - (1 - k) ** 3)))
        if (k < 1) anim = requestAnimationFrame(pas)
      }
      cancelAnimationFrame(anim); anim = requestAnimationFrame(pas)
    }
    const obs = new IntersectionObserver((entrees) => entrees.forEach((e) => e.isIntersecting && compter()), { threshold: 0.6 })
    obs.observe(el)
    return () => { obs.disconnect(); cancelAnimationFrame(anim) }
  }, [valeur, duree])

  return <span ref={ref}>{affiche.toLocaleString('fr-FR')}</span>
}
