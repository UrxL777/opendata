// ═══ INSTALLER OPENDATA SUR SON TÉLÉPHONE (application PWA, sans passer par un store) ═══
// Démarche :
//   1. si le site est déjà ouvert comme une application installée, on n'affiche rien
//   2. Android (Chrome, Edge…) : le navigateur prévient qu'il peut installer le site (événement beforeinstallprompt) ;
//      on garde cet événement et le bouton « Installer » lance l'installation : l'icône arrive sur l'écran d'accueil
//   3. iPhone et iPad : Apple n'autorise pas de bouton d'installation automatique ; on montre les 2 gestes
//      (bouton Partager, puis « Sur l'écran d'accueil »)
//   4. le bandeau apparaît tout seul sur téléphone, quelques secondes après l'arrivée ; fermé, il revient 7 jours plus tard
//   5. le lien « Installer l'application » du pied de page rouvre ces explications à tout moment (événement ouvrir-installation)

import { useEffect, useState } from 'react'
import { X, Share, SquarePlus, Download } from 'lucide-react'
import LogOpenData from './LogOpenData'

const CLE_FERME = 'bandeau_installation_ferme_le'
const SEPT_JOURS = 7 * 24 * 3600 * 1000

const estInstallee = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
const estApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const estTelephone = () => window.matchMedia('(max-width: 860px)').matches || estApple()

export default function BandeauInstallation() {
  const [demande, setDemande] = useState(null)   // l'événement d'installation d'Android, gardé pour plus tard
  const [visible, setVisible] = useState(false)
  const [complet, setComplet] = useState(false)   // explications complètes (ouvertes depuis le pied de page)

  useEffect(() => {
    if (estInstallee()) return
    const garder = (e) => { e.preventDefault(); setDemande(e) }
    const installee = () => { setVisible(false); setComplet(false) }
    const ouvrir = () => { setComplet(true); setVisible(true) }
    window.addEventListener('beforeinstallprompt', garder)
    window.addEventListener('appinstalled', installee)
    window.addEventListener('ouvrir-installation', ouvrir)
    // Le bandeau s'ouvre tout seul sur téléphone, sauf s'il a été fermé il y a moins de 7 jours
    let ferme = 0
    try { ferme = Number(localStorage.getItem(CLE_FERME) || 0) } catch { /* pas de mémoire : le bandeau peut revenir */ }
    const minuterie = estTelephone() && Date.now() - ferme > SEPT_JOURS ? setTimeout(() => setVisible(true), 4000) : null
    return () => {
      clearTimeout(minuterie)
      window.removeEventListener('beforeinstallprompt', garder)
      window.removeEventListener('appinstalled', installee)
      window.removeEventListener('ouvrir-installation', ouvrir)
    }
  }, [])

  function fermer() {
    setVisible(false); setComplet(false)
    try { localStorage.setItem(CLE_FERME, String(Date.now())) } catch { /* rien à garder */ }
  }
  async function installer() {
    if (!demande) return
    demande.prompt()
    const { outcome } = await demande.userChoice
    setDemande(null)
    if (outcome === 'accepted') setVisible(false)
  }

  if (!visible || estInstallee()) return null
  const apple = estApple()

  return (
    <div role="dialog" aria-label="Installer OpenData" className={complet ? 'fixed inset-0 z-[60] bg-voile/40 flex items-end sm:items-center justify-center p-4' : ''}
      onClick={complet ? fermer : undefined}>
      <div onClick={(e) => e.stopPropagation()}
        className={`bg-fond border border-bordure shadow-xl rounded-2xl p-4 flex flex-col gap-3 ${complet ? 'w-full max-w-md' : 'fixed z-[55] left-3 right-3 sm:left-auto sm:right-4 sm:w-96'}`}
        style={complet ? undefined : { bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="flex items-start gap-3">
          <LogOpenData tailleIcone={34} afficherTexte={false} />
          <div className="flex-1">
            <p className="font-semibold text-texte-titre">Installez OpenData sur votre téléphone</p>
            <p className="text-sm text-texte-doux">Sans passer par un store : l’icône arrive sur votre écran d’accueil, comme une application.</p>
          </div>
          <button type="button" onClick={fermer} aria-label="Fermer" className="p-1 rounded-lg text-texte-discret hover:bg-fond-gris"><X size={18} /></button>
        </div>

        {/* Android (et ordinateur avec Chrome) : un bouton qui installe directement */}
        {demande && (
          <button type="button" onClick={installer} className="flex items-center justify-center gap-2 bg-principal hover:bg-principal-survol text-texte-inverse rounded-full py-2.5 text-sm font-semibold">
            <Download size={16} /> Installer
          </button>
        )}

        {/* iPhone : les deux gestes ; autre navigateur sans bouton : la même marche à suivre par le menu */}
        {(apple || complet || !demande) && (
          <ol className="flex flex-col gap-2 text-sm text-texte">
            {apple || !demande ? (
              <>
                <li className="flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-fond-bleu-clair text-principal-survol grid place-items-center text-xs font-bold">1</span>
                  {apple ? <>Touchez <Share size={16} className="text-principal" /> <b>Partager</b> en bas de Safari</> : <>Ouvrez le menu <b>⋮</b> de votre navigateur</>}</li>
                <li className="flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-fond-bleu-clair text-principal-survol grid place-items-center text-xs font-bold">2</span>
                  {apple ? <>Choisissez <SquarePlus size={16} className="text-principal" /> <b>Sur l’écran d’accueil</b></> : <>Choisissez <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b></>}</li>
              </>
            ) : null}
            {complet && !apple && demande && <li className="text-texte-doux text-xs">Sur iPhone : bouton Partager de Safari, puis « Sur l’écran d’accueil ».</li>}
            {complet && apple && <li className="text-texte-doux text-xs">Sur Android : un bouton « Installer » apparaît directement sur le site, dans Chrome.</li>}
          </ol>
        )}
      </div>
    </div>
  )
}
