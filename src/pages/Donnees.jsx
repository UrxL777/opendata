// ═══ LE CATALOGUE DES JEUX DE DONNÉES (adresse /donnees) ═══
// Démarche :
//   1. charger les catégories (pour le filtre)
//   2. lire la vue SQL vue_jeux_avec_pseudo : chaque jeu avec ses fichiers, du plus récent au plus ancien ;
//      la base filtre par catégorie (eq) et par titre (ilike)
//   3. lire le nombre de lignes de chaque jeu dans son rapport de nettoyage (table analyses), sans nouvelle table
//   4. filtre par format : un jeu s'affiche s'il a AU MOINS un fichier dans le format choisi
//   5. affichage au choix : carrousel 3D, ou grille de 12 jeux par page (Pagination), avec les mêmes cartes

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { supabase } from '../supabase'
import { couleursCategorie } from '../utilitaires/couleursCategories'
import Pagination from '../composants/Pagination'
import Carrousel3D from '../composants/Carrousel3D'

const DATASETS_PAR_PAGE = 12
// Les formats du filtre ; « XLSX » couvre aussi les anciens fichiers Excel (.xls)
const FORMATS = { CSV: ['csv'], XLSX: ['xlsx', 'xls'], JSON: ['json'] }

const formatsDuJeu = (jeu) => [...new Set((jeu.fichiers ?? []).map((f) => String(f.format || '').toUpperCase()).filter(Boolean))]

// La carte d'un jeu dans le carrousel : catégorie · formats, titre, description, lignes et téléchargements
function CarteJeuCarrousel({ jeu, lignes }) {
  const [fond, texte, rond] = couleursCategorie(jeu.categories?.nom)
  const telechargements = (jeu.fichiers ?? []).reduce((acc, f) => acc + (f.telechargements ?? 0), 0)
  return (
    <div className="cc" style={{ '--c-fond': fond, '--c-texte': texte, '--c-rond': rond }}>
      <p className="cc-nb">{[jeu.categories?.nom, ...formatsDuJeu(jeu)].filter(Boolean).join(' · ')}</p>
      <h3>{jeu.titre}</h3>
      {jeu.description && <p className="cc-desc">{jeu.description}</p>}
      <div className="cc-bas">
        <span className="cc-meta">{lignes != null ? <><b>{Number(lignes).toLocaleString('fr-FR')}</b> lignes · </> : ''}↓ {telechargements}</span>
      </div>
    </div>
  )
}

export default function Donnees() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [categories, setCategories] = useState([])
  const [jeux, setJeux] = useState([])
  const [lignesParJeu, setLignesParJeu] = useState({})
  const [recherche, setRecherche] = useState('')
  const [format, setFormat] = useState('')
  const [vue, setVue] = useState(() => { try { return localStorage.getItem('vue_donnees') || 'carrousel' } catch { return 'carrousel' } })
  // La page de la grille est dans l'adresse (?page=2) : « Retour » revient à la page d'avant
  const pageCourante = Number(searchParams.get('page')) || 1
  const changerPage = (n) => setSearchParams((p) => { const s = new URLSearchParams(p); if (n > 1) s.set('page', n); else s.delete('page'); return s })
  // Une nouvelle recherche ou un nouveau filtre : retour à la page 1, sans ajouter d'étape à l'historique
  const premierePage = () => { if (searchParams.get('page')) setSearchParams((p) => { const s = new URLSearchParams(p); s.delete('page'); return s }, { replace: true }) }

  const categorieActive = searchParams.get('categorie') ?? ''

  useEffect(() => {
    // 1. Les catégories, pour le menu de filtre
    supabase.from('categories').select('*').order('nom').then(({ data }) => setCategories(data ?? []))
  }, [])

  useEffect(() => {
    async function charger() {
      // 2. Les jeux visibles avec le pseudo de leur auteur (vue SQL) et leurs fichiers
      let requete = supabase
        .from('vue_jeux_avec_pseudo')
        .select('*, categories(nom), fichiers(format, taille, telechargements, nom_fichier)')
        .order('cree_le', { ascending: false })
        .eq('visible', true)
      if (categorieActive) requete = requete.eq('categorie_id', categorieActive)
      if (recherche) requete = requete.ilike('titre', `%${recherche}%`)
      const { data } = await requete
      setJeux(data ?? [])
      // 3. Le nombre de lignes de chaque jeu, lu dans son rapport de nettoyage
      const ids = (data ?? []).map((j) => j.id)
      if (ids.length) {
        const { data: rapports } = await supabase.from('analyses').select('fichier_id, lignes:resultats->rapport->lignes_apres').in('fichier_id', ids)
        setLignesParJeu(Object.fromEntries((rapports ?? []).map((r) => [r.fichier_id, r.lignes])))
      }
    }
    charger()
  }, [categorieActive, recherche])

  function changerCategorie(id) {
    if (id === '') setSearchParams({})
    else setSearchParams({ categorie: id })   // la nouvelle adresse n'a pas de ?page : retour à la page 1
  }
  function changerVue(v) { setVue(v); try { localStorage.setItem('vue_donnees', v) } catch { /* préférence simplement non gardée */ } }

  // 4. Le filtre par format, fait sur la page (un jeu peut avoir plusieurs fichiers, donc plusieurs formats)
  const jeuxFiltres = useMemo(() => (format ? jeux.filter((j) => (j.fichiers ?? []).some((f) => FORMATS[format].includes(String(f.format || '').toLowerCase()))) : jeux), [jeux, format])
  const ouvrir = useCallback((i) => { const j = jeuxFiltres[i]; if (j) navigate(`/donnees/${j.id}`) }, [jeuxFiltres, navigate])

  const totalPages = Math.ceil(jeuxFiltres.length / DATASETS_PAR_PAGE)
  const jeuxPage = jeuxFiltres.slice((pageCourante - 1) * DATASETS_PAR_PAGE, pageCourante * DATASETS_PAR_PAGE)
  const nomCategorie = categories.find((c) => String(c.id) === categorieActive)?.nom

  return (
    <div>
      <main className="max-w-6xl mx-auto px-4 py-10">
        <div className="flex flex-wrap justify-between items-end gap-4 mb-6">
          <div>
            <p className="text-principal-survol font-mono text-xs tracking-widest uppercase">Données</p>
            <h1 className="text-3xl md:text-4xl font-bold text-texte-titre">Les jeux de données</h1>
          </div>
          <p className="text-texte-doux max-w-md">Faites glisser les cartes et cliquez sur celle qui vous intéresse : vous verrez son aperçu, son rapport de qualité, ses colonnes et son dashboard.</p>
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          <label className="flex flex-[1_1_320px] items-center gap-2 border border-bordure rounded-xl px-4 py-2.5 bg-fond focus-within:border-bordure-focus">
            <Search size={18} className="text-texte-discret" />
            <input value={recherche} onChange={(e) => { setRecherche(e.target.value); premierePage() }}
              placeholder="Rechercher : budget, population, ventes…" aria-label="Rechercher un jeu de données" className="flex-1 min-w-0 outline-none text-sm bg-transparent" />
          </label>
          <select value={categorieActive} onChange={(e) => changerCategorie(e.target.value)} aria-label="Catégorie"
            className="border border-bordure rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-bordure-focus bg-fond">
            <option value="">Toutes les catégories</option>
            {categories.map((cat) => <option key={cat.id} value={String(cat.id)}>{cat.nom}</option>)}
          </select>
          <select value={format} onChange={(e) => { setFormat(e.target.value); premierePage() }} aria-label="Format"
            className="border border-bordure rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-bordure-focus bg-fond">
            <option value="">Tous les formats</option>
            {Object.keys(FORMATS).map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div className="bascule mb-2" role="group" aria-label="Affichage">
          <button type="button" className={vue === 'carrousel' ? 'on' : ''} onClick={() => changerVue('carrousel')}>Carrousel</button>
          <button type="button" className={vue === 'grille' ? 'on' : ''} onClick={() => changerVue('grille')}>Grille</button>
        </div>
        <p className="text-sm text-texte-discret mb-4">{jeuxFiltres.length} jeu{jeuxFiltres.length > 1 ? 'x' : ''} de données{nomCategorie ? ` · ${nomCategorie}` : ''}</p>

        {jeuxFiltres.length === 0 ? (
          <div className="text-center text-texte-doux py-14">
            {nomCategorie && !recherche && !format ? (
              <>
                <p className="font-semibold text-texte">Aucun jeu de données dans « {nomCategorie} » pour l’instant.</p>
                <p className="mt-1">Le premier fichier publié dans cette catégorie apparaîtra ici, avec son rapport de qualité et son dashboard.</p>
              </>
            ) : <p>Aucun jeu de données ne correspond. Essayez un autre mot, une autre catégorie ou un autre format.</p>}
            {(categorieActive || format) && (
              <button type="button" onClick={() => { changerCategorie(''); setFormat('') }} className="mt-4 border border-bordure rounded-full px-5 py-2 text-sm font-semibold text-texte hover:border-principal hover:text-principal">
                Voir toutes les catégories
              </button>
            )}
          </div>
        ) : vue === 'carrousel' ? (
          <Carrousel3D elements={jeuxFiltres} onOuvrir={ouvrir} etiquette="Jeux de données" legende="Glissez pour parcourir · cliquez sur une carte pour l'ouvrir"
            rendreCarte={(jeu) => <CarteJeuCarrousel jeu={jeu} lignes={lignesParJeu[jeu.id]} />} />
        ) : (
          <>
            {/* La grille : les mêmes cartes que le carrousel (mêmes couleurs, même design), rangées en lignes */}
            <div className="grille-cartes">
              {jeuxPage.map((jeu) => (
                <Link key={jeu.id} to={`/donnees/${jeu.id}`} aria-label={`Ouvrir ${jeu.titre}`}>
                  <CarteJeuCarrousel jeu={jeu} lignes={lignesParJeu[jeu.id]} />
                </Link>
              ))}
            </div>
            <Pagination pageCourante={pageCourante} totalPages={totalPages} onChanger={changerPage} />
          </>
        )}
      </main>
    </div>
  )
}
