// ═══ L'ANIMATION DE L'ACCUEIL : Atlas au travail, en 3D ═══
// Atlas, robot assis à son bureau, est entouré d'écrans holographiques : le fichier, le sens des colonnes,
// Python qui range, Python qui calcule, et le dashboard devant lui (Lire → Ranger → Calculer → Afficher, en boucle).
// Démarche :
//   1. la page s'affiche tout de suite avec le décor (fond violet, étapes, bulle d'Atlas)
//   2. la scène 3D (sceneAtlas.js, avec Three.js) est chargée à part, puis démarre dans la boîte
//   3. sans WebGL (vieil appareil), un message simple remplace la scène
//   4. si le visiteur a demandé moins d'animations, seule l'image finale (le dashboard) s'affiche

import { useEffect, useRef, useState } from 'react'

const ETAPES = ['1 · Lire', '2 · Ranger', '3 · Calculer', '4 · Afficher']

const webglDisponible = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
}

export default function AnimationIntro() {
  const boite = useRef(null)
  const bulle = useRef(null)
  const etapes = useRef(null)
  const [sansWebgl, setSansWebgl] = useState(() => !webglDisponible())

  useEffect(() => {
    if (sansWebgl) return
    let arreter = null, annule = false
    import('./sceneAtlas').then(({ demarrer }) => {
      if (annule || !boite.current) return
      arreter = demarrer(boite.current, {
        bulle: bulle.current,
        pastilles: [...etapes.current.children],
        calme: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      })
    }).catch(() => setSansWebgl(true))
    return () => { annule = true; if (arreter) arreter() }
  }, [sansWebgl])

  return (
    <div ref={boite} className="scene-atlas" role="img" aria-label="Atlas, l'agent IA d'OpenData, travaille devant des écrans : il lit le fichier, Python range et calcule, puis le dashboard s'affiche">
      <div ref={etapes} className="scene-atlas-etapes" aria-hidden="true">
        {ETAPES.map((e, i) => <span key={e} className={i === 0 ? 'on' : ''}>{e}</span>)}
      </div>
      {sansWebgl
        ? <p className="scene-atlas-repli">Atlas lit vos données, Python les range et les calcule, puis Atlas vous explique le dashboard.</p>
        : <p className="scene-atlas-bulle" aria-hidden="true"><span className="qui">Atlas</span><span ref={bulle}>Je lis le fichier, colonne par colonne…</span></p>}
    </div>
  )
}
