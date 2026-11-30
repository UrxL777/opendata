// ═══ LE MESSAGE D'ACCUEIL : OPENDATA PEUT S'INSTALLER SANS PASSER PAR UN STORE (application PWA) ═══
// Démarche :
//   1. à CHAQUE visite, sur ordinateur comme sur téléphone, une fenêtre s'ouvre au milieu de l'écran ;
//      cliquer à côté ne la ferme pas : seul le bouton « OK, compris » la ferme (pour cette visite : sessionStorage).
//      Si le visiteur coche « Ne plus afficher ce message », elle ne revient plus jamais dans ce navigateur (localStorage).
//   2. si le site est déjà ouvert comme une application installée, rien ne s'affiche
//   3. la marche à suivre dépend de l'appareil :
//        - Android et ordinateur avec Chrome ou Edge : le navigateur prévient qu'il peut installer le site
//          (événement beforeinstallprompt) ; le bouton « Installer » lance alors l'installation directement
//        - iPhone et iPad : Apple n'autorise pas de bouton automatique ; on montre les 2 gestes dans Safari
//        - ordinateur : l'icône d'installation de la barre d'adresse, ou le menu du navigateur
//   4. le lien « Installer l'application » du pied de page rouvre la fenêtre à tout moment (événement ouvrir-installation)

import { useEffect, useState } from 'react'
import { Share, SquarePlus, Download, MonitorDown } from 'lucide-react'
import LogOpenData from './LogOpenData'

const CLE_JAMAIS = 'installation_ne_plus_afficher'   // case cochée : plus jamais (ce navigateur)
const CLE_VISITE = 'installation_vu_cette_visite'     // « OK, compris » : plus pendant cette visite

const estInstallee = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
const estApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const estTelephone = () => /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || estApple()
const estSafariMac = () => /macintosh/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/chrome|edg/i.test(navigator.userAgent)

function Etape({ numero, children }) {
  return (
    <li className="flex items-center gap-2 flex-wrap">
      <span className="w-6 h-6 rounded-full bg-fond-bleu-clair text-principal-survol grid place-items-center text-xs font-bold shrink-0">{numero}</span>
      {children}
    </li>
  )
}

export default function BandeauInstallation() {
  const [demande, setDemande] = useState(null)   // l'événement d'installation du navigateur, gardé pour le bouton « Installer »
  const [visible, setVisible] = useState(false)
  const [plusJamais, setPlusJamais] = useState(false)

  useEffect(() => {
    if (estInstallee()) return
    const garder = (e) => { e.preventDefault(); setDemande(e) }
    const installee = () => setVisible(false)
    const ouvrir = () => setVisible(true)
    window.addEventListener('beforeinstallprompt', garder)
    window.addEventListener('appinstalled', installee)
    window.addEventListener('ouvrir-installation', ouvrir)
    // Chaque visite : la fenêtre s'ouvre après un court instant, le temps que la page s'affiche
    let dejaVu = false
    try { dejaVu = localStorage.getItem(CLE_JAMAIS) === 'oui' || sessionStorage.getItem(CLE_VISITE) === 'oui' } catch { /* pas de mémoire : on montre le message */ }
    const minuterie = dejaVu ? null : setTimeout(() => setVisible(true), 1500)
    return () => {
      clearTimeout(minuterie)
      window.removeEventListener('beforeinstallprompt', garder)
      window.removeEventListener('appinstalled', installee)
      window.removeEventListener('ouvrir-installation', ouvrir)
    }
  }, [])

  // Pendant que la fenêtre est ouverte, la page derrière ne défile pas
  useEffect(() => {
    document.body.style.overflow = visible ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [visible])

  function compris() {
    setVisible(false)
    try {
      sessionStorage.setItem(CLE_VISITE, 'oui')
      if (plusJamais) localStorage.setItem(CLE_JAMAIS, 'oui')
    } catch { /* rien à garder */ }
  }
  async function installer() {
    if (!demande) return
    demande.prompt()
    const { outcome } = await demande.userChoice
    setDemande(null)
    if (outcome === 'accepted') compris()
  }

  if (!visible || estInstallee()) return null
  const apple = estApple(), telephone = estTelephone()

  return (
    // Le voile ne ferme PAS la fenêtre : seul « OK, compris » la ferme
    <div className="fixed inset-0 z-[70] bg-voile/45 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="titre-installation">
      <div className="bg-fond rounded-2xl shadow-2xl w-full max-w-md p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <LogOpenData tailleIcone={40} afficherTexte={false} />
          <h2 id="titre-installation" className="text-xl font-bold text-texte-titre leading-tight">Installez OpenData sur votre {telephone ? 'téléphone' : 'ordinateur'}</h2>
        </div>
        <p className="text-sm text-texte">
          Pour le moment, OpenData n’est pas sur les stores : vous pouvez l’installer <b>directement depuis ce site</b>, sur téléphone comme sur ordinateur.
          Il s’ouvre ensuite comme une application, avec son icône.
        </p>

        {/* Chrome, Edge ou Android : un bouton qui installe directement */}
        {demande && (
          <button type="button" onClick={installer} className="flex items-center justify-center gap-2 bg-principal hover:bg-principal-survol text-texte-inverse rounded-full py-2.5 text-sm font-semibold">
            <Download size={16} /> Installer maintenant
          </button>
        )}

        <ol className="flex flex-col gap-2 text-sm text-texte bg-fond-doux rounded-xl p-4">
          {apple ? (
            <>
              <Etape numero="1">Dans Safari, touchez <Share size={16} className="text-principal" /> <b>Partager</b></Etape>
              <Etape numero="2">Choisissez <SquarePlus size={16} className="text-principal" /> <b>Sur l’écran d’accueil</b></Etape>
            </>
          ) : telephone ? (
            <>
              <Etape numero="1">Ouvrez le menu <b>⋮</b> de votre navigateur</Etape>
              <Etape numero="2">Choisissez <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b></Etape>
            </>
          ) : estSafariMac() ? (
            <>
              <Etape numero="1">Dans le menu <b>Fichier</b> de Safari</Etape>
              <Etape numero="2">Choisissez <b>Ajouter au Dock</b></Etape>
            </>
          ) : (
            <>
              <Etape numero="1">Cliquez sur l’icône <MonitorDown size={16} className="text-principal" /> à droite de la barre d’adresse, ou ouvrez le menu <b>⋮</b></Etape>
              <Etape numero="2">Choisissez <b>Installer OpenData</b></Etape>
            </>
          )}
        </ol>
        <p className="text-xs text-texte-discret">Vous retrouverez ces explications à tout moment avec le lien « Installer l’application », en bas de chaque page.</p>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <label className="flex items-center gap-2 text-sm text-texte-doux cursor-pointer select-none">
            <input type="checkbox" checked={plusJamais} onChange={(e) => setPlusJamais(e.target.checked)} className="w-4 h-4 accent-[var(--orange-opendata)]" />
            Ne plus afficher ce message
          </label>
          <button type="button" onClick={compris} autoFocus className="border border-bordure rounded-full px-6 py-2.5 text-sm font-semibold text-texte hover:border-principal hover:text-principal">
            OK, compris
          </button>
        </div>
      </div>
    </div>
  )
}
