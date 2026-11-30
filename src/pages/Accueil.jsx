// ═══ PAGE D'ACCUEIL (adresse /) ═══
// Trois parties :
//   1. l'introduction, avec l'animation Lire → Ranger → Calculer → Afficher (AnimationIntro)
//   2. les chiffres de la plateforme, qui recomptent à chaque passage (CompteurAnime)
//   3. les catégories, en carrousel 3D : un clic ouvre la page Données filtrée sur la catégorie
// Démarche : au chargement, la page COMPTE dans Supabase (supabase-js) :
//   les jeux visibles, les inscrits, les dashboards terminés, les téléchargements, et les jeux de chaque catégorie.
// Les chiffres ne sont jamais écrits à la main : ils sont recalculés à chaque visite.

import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { IconeCategorie } from '../utilitaires/iconeCategorie'
import { couleursCategorie } from '../utilitaires/couleursCategories'
import AnimationIntro from '../composants/accueil/AnimationIntro'
import CompteurAnime from '../composants/CompteurAnime'
import Carrousel3D from '../composants/Carrousel3D'

export default function Accueil() {
  const navigate = useNavigate()
  const [stats, setStats] = useState({ jeux: 0, utilisateurs: 0, telechargements: 0, dashboards: 0 })
  const [categories, setCategories] = useState([])

  useEffect(() => {
    async function charger() {
      // Les 6 demandes partent EN MÊME TEMPS (Promise.all) : les chiffres arrivent plus vite qu'une par une
      const [rJeux, rUtilisateurs, rDashboards, rFichiers, rCats, rComptages] = await Promise.all([
        // 1. Nombre de jeux visibles (count : Supabase compte sans renvoyer les lignes)
        supabase.from('jeux_de_donnees').select('*', { count: 'exact', head: true }).eq('visible', true),
        // 2. Nombre d'inscrits (table profiles)
        supabase.from('profiles').select('*', { count: 'exact', head: true }),
        // 3. Les dashboards créés par Atlas (seulement ceux qui sont prêts)
        supabase.from('dashboards').select('*', { count: 'exact', head: true }).eq('statut', 'termine'),
        // 4. Le compteur de téléchargements de chaque fichier
        supabase.from('fichiers').select('telechargements'),
        // 5. Les catégories, puis la catégorie de chaque jeu visible
        supabase.from('categories').select('*').order('nom', { ascending: true }),
        supabase.from('jeux_de_donnees').select('categorie_id').eq('visible', true),
      ])
      const telechargements = rFichiers.data?.reduce((acc, f) => acc + (f.telechargements ?? 0), 0) ?? 0
      const compte = {}
      rComptages.data?.forEach((j) => { if (j.categorie_id) compte[j.categorie_id] = (compte[j.categorie_id] ?? 0) + 1 })
      const catsAvecCompte = (rCats.data ?? []).map((c) => ({ ...c, nb_jeux: compte[c.id] ?? 0 })).sort((a, b) => b.nb_jeux - a.nb_jeux)

      setStats({ jeux: rJeux.count ?? 0, utilisateurs: rUtilisateurs.count ?? 0, telechargements, dashboards: rDashboards.count ?? 0 })
      setCategories(catsAvecCompte)
    }
    charger()
  }, [])

  // Un clic sur une catégorie : la page Données s'ouvre, déjà filtrée
  const ouvrirCategorie = useCallback((i) => { const c = categories[i]; if (c) navigate(`/donnees?categorie=${c.id}`) }, [categories, navigate])

  const carteCategorie = (c) => {
    const [fond, texte, rond] = couleursCategorie(c.nom)
    return (
      <div className="cc" style={{ '--c-fond': fond, '--c-texte': texte, '--c-rond': rond }}>
        <div className="cc-icone"><IconeCategorie taille={26} /></div>
        <p className="cc-nb">{c.nb_jeux ? `${c.nb_jeux} jeu${c.nb_jeux > 1 ? 'x' : ''} de données` : 'Bientôt'}</p>
        <h3>{c.nom}</h3>
        {c.description && <p className="cc-desc">{c.description}</p>}
        <div className="cc-bas"><span className="cc-ouvrir">Voir les données →</span></div>
      </div>
    )
  }

  const CHIFFRES = [
    [stats.jeux, 'jeux de données publiés'],
    [stats.utilisateurs, 'utilisateurs inscrits'],
    [stats.dashboards, 'dashboards créés'],
    [stats.telechargements, 'téléchargements'],
  ]

  return (
    <div>
      {/* 1. L'introduction et l'animation */}
      <section className="bg-gradient-to-b from-degrade-debut to-degrade-fin border-b border-bordure">
        <div className="max-w-6xl mx-auto px-4 py-12 md:py-16 grid grid-cols-1 md:grid-cols-[0.9fr_1.1fr] gap-10 items-center">
          <div className="flex flex-col gap-4">
            <p className="text-principal-survol font-mono text-xs tracking-widest uppercase">Données ouvertes · analysées par Atlas</p>
            <h1 className="text-4xl md:text-[3.3rem] leading-[1.05] font-extrabold text-texte-titre">
              Vos données, <span className="text-principal">rangées, calculées</span> et expliquées.
            </h1>
            <p className="text-texte-doux text-lg max-w-xl">
              Déposez votre fichier CSV, Excel ou JSON : il est lu, nettoyé, analysé et transformé en dashboard avec Atlas, notre agent IA, qui vous l’explique et répond à vos questions.
            </p>
            <p className="text-sm text-texte-discret max-w-xl">
              Vous avez modifié un fichier déjà publié ? Republiez-le simplement : la nouvelle version est reconnue automatiquement.
            </p>
          </div>
          <AnimationIntro />
        </div>
      </section>

      {/* 2. Les chiffres de la plateforme */}
      <section className="max-w-6xl mx-auto px-4 py-12 grid grid-cols-2 lg:grid-cols-4 gap-6">
        {CHIFFRES.map(([valeur, libelle]) => (
          <div key={libelle} className="border-t-2 border-principal pt-3">
            <p className="text-3xl md:text-[2.8rem] font-extrabold text-texte-titre leading-tight tabular-nums" style={{ fontFamily: 'Sora, system-ui, sans-serif' }}>
              <CompteurAnime valeur={valeur} />
            </p>
            <p className="text-texte-doux text-sm">{libelle}</p>
          </div>
        ))}
      </section>

      {/* 3. Les catégories en carrousel 3D */}
      <section className="bg-fond-doux border-y border-bordure py-14 overflow-hidden">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex flex-wrap justify-between items-end gap-4 mb-4">
            <div>
              <p className="text-principal-survol font-mono text-xs tracking-widest uppercase">Le catalogue</p>
              <h2 className="text-3xl md:text-4xl font-bold text-texte-titre">Parcourez les catégories</h2>
            </div>
            <p className="text-texte-doux max-w-md">Chaque catégorie rassemble des jeux de données nettoyés, avec leur rapport de qualité et leur dashboard.</p>
          </div>
          <Carrousel3D elements={categories} rendreCarte={carteCategorie} onOuvrir={ouvrirCategorie} largeur={270} etiquette="Catégories"
            legende="Glissez pour parcourir les catégories · cliquez sur une carte pour voir ses données" />
        </div>
      </section>
    </div>
  )
}
