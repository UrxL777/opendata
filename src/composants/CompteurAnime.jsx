// ═══ UN CHIFFRE QUI COMPTE ═══
// Le chiffre recompte de 0 à sa valeur chaque fois qu'il entre dans l'écran (IntersectionObserver).
// Si le visiteur a demandé moins d'animations (réglage du téléphone ou de l'ordinateur), le chiffre s'affiche directement.
// Hors animation, c'est TOUJOURS la vraie valeur qui s'affiche : même si le comptage ne se lance pas
// (chiffres arrivés pendant que le bloc était à moitié visible, appareil lent…), on ne reste jamais bloqué sur 0.

import { useEffect, useRef, useState } from 'react'

export default function CompteurAnime({ valeur, duree = 1300 }) {
  const ref = useRef(null)
  const [compte, setCompte] = useState(null)   // le chiffre pendant le comptage ; null = afficher la vraie valeur

  useEffect(() => {
    const el = ref.current
    if (!el || !valeur || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    let anim = 0
    const compter = () => {
      const t0 = performance.now()
      const pas = (t) => {
        const k = Math.min(1, (t - t0) / duree)
        if (k < 1) { setCompte(Math.round(valeur * (1 - (1 - k) ** 3))); anim = requestAnimationFrame(pas) } else setCompte(null)
      }
      cancelAnimationFrame(anim); anim = requestAnimationFrame(pas)
    }
    const obs = new IntersectionObserver((entrees) => entrees.forEach((e) => e.isIntersecting && compter()), { threshold: 0.3 })
    obs.observe(el)
    return () => { obs.disconnect(); cancelAnimationFrame(anim); setCompte(null) }
  }, [valeur, duree])

  return <span ref={ref}>{(compte ?? valeur).toLocaleString('fr-FR')}</span>
}
