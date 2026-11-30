// ═══ LE PLAN DU SITE ═══
// App déclare chaque adresse et la page qui s'affiche (React Router).
// Le menu (Navigation), le pied de page et le bandeau d'installation sur téléphone sont présents sur toutes les pages.
// TitreDePage donne à chaque page son titre et sa description (ce que Google et les partages affichent).

import { useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Navigation from './composants/Navigation'
import PiedDePage from './composants/PiedDePage'
import BandeauInstallation from './composants/BandeauInstallation'
import Accueil from './pages/Accueil'
import Donnees from './pages/Donnees'
import Detail from './pages/Detail'
import Dashboards from './pages/Dashboards'
import Dashboard from './pages/Dashboard'
import ReinitalisationMdp from './pages/ReinitalisationMdp'

// Affiche chaque nouvelle page depuis le haut
function RemonterEnHaut() {
  const { pathname, search } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname, search])
  return null
}

// Le titre et la description de chaque page (lus par Google) ; la page d'un jeu ou d'un dashboard met ensuite le titre du jeu
const PAGES = {
  '/': ['OpenData — données ouvertes expliquées par Atlas', 'Publiez un fichier CSV, Excel ou JSON : OpenData le nettoie, fait les calculs et construit un dashboard qu’Atlas, son IA, vous explique.'],
  '/donnees': ['Les jeux de données · OpenData', 'Explorez et téléchargez gratuitement des jeux de données ouverts, nettoyés, avec leur rapport de qualité et leur dashboard.'],
  '/dashboards': ['Les dashboards · OpenData', 'Les dashboards créés automatiquement pour chaque jeu de données publié sur OpenData, expliqués par Atlas.'],
}
function TitreDePage() {
  const { pathname } = useLocation()
  useEffect(() => {
    const [titre, description] = PAGES[pathname] ?? PAGES['/']
    document.title = titre
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
  }, [pathname])
  return null
}

export default function App() {

  return (
      <div className="min-h-screen bg-fond-doux flex flex-col">
        <RemonterEnHaut />
        <TitreDePage />
        <Navigation />
        <div className="flex-1">
          <Routes>
            {/* Une ligne = une adresse → une page */}
            <Route path="/" element={<Accueil />} />
            <Route path="/donnees" element={<Donnees />} />
            <Route path="/donnees/:id" element={<Detail />} />
            <Route path="/dashboards" element={<Dashboards />} />
            <Route path="/dashboards/:id" element={<Dashboard />} />
            <Route path="/reinitialisation-mdp" element={<ReinitalisationMdp />} />
          </Routes>
        </div>
        <PiedDePage />
        <BandeauInstallation />
      </div>
  )
}