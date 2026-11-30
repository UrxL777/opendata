// ═══ LE PIED DE PAGE, en bas de toutes les pages : liens et informations sur OpenData ═══

import { useState } from 'react'
import { MapPin, Phone, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import LogOpenData from './LogOpenData'
import { ouvrirInstallation } from '../utilitaires/installation'

// Recevoir les nouveautés par e-mail : l'adresse est enregistrée dans la table « abonnes » (Supabase).
// La table n'accepte que l'ajout depuis le site (personne ne peut lire la liste) ; une adresse ne peut y être qu'une fois.
function InscriptionNouveautes() {
  const [email, setEmail] = useState('')
  const [etat, setEtat] = useState({ type: '', texte: '' })
  const [envoi, setEnvoi] = useState(false)

  async function inscrire(e) {
    e.preventDefault()
    setEnvoi(true)
    const { error } = await supabase.from('abonnes').insert({ email: email.trim().toLowerCase() })
    setEnvoi(false)
    if (!error) { setEtat({ type: 'ok', texte: 'Merci ! Vous recevrez les nouveaux jeux de données par e-mail.' }); setEmail(''); return }
    if (error.code === '23505') setEtat({ type: 'ok', texte: 'Vous êtes déjà inscrit avec cette adresse.' })
    else if (error.code === '23514') setEtat({ type: 'erreur', texte: 'Cette adresse e-mail ne semble pas valide.' })
    else setEtat({ type: 'erreur', texte: 'L’inscription n’a pas pu être enregistrée. Réessayez dans un instant.' })
  }

  return (
    <form onSubmit={inscrire} className="mt-4 flex flex-col gap-2">
      <label htmlFor="lettre-email" className="text-sm font-semibold text-texte-titre">Recevoir les nouveautés par e-mail</label>
      <div className="flex gap-2">
        <input id="lettre-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Votre e-mail"
          className="flex-1 min-w-0 rounded-full border border-bordure bg-fond px-4 py-2 text-sm text-texte focus:outline-none focus:border-bordure-focus" />
        <button type="submit" disabled={envoi} className="rounded-full bg-principal hover:bg-principal-survol text-texte-inverse px-4 py-2 text-sm font-semibold disabled:opacity-60">
          {envoi ? '…' : 'S’abonner'}
        </button>
      </div>
      {etat.texte && <p role="status" className={`text-xs ${etat.type === 'ok' ? 'text-texte-principal-fonce' : 'text-texte-erreur'}`}>{etat.texte}</p>}
    </form>
  )
}

export default function PiedDePage() {
  return (
    <footer className="bg-pied-de-page text-texte-pied-de-page border-t border-bordure-pied-de-page mt-16">
      <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">

        {/* Contact */}
        <div>
          <h3 className="text-texte-titre font-semibold mb-3">Contact</h3>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <MapPin size={14} className="text-texte-bleu-doux shrink-0" />
              Abidjan, Côte d'Ivoire
            </li>
            <li className="flex items-center gap-2">
              <Phone size={14} className="text-texte-bleu-doux shrink-0" />
              +225 07 483 365 67 / +225 05 554 894 83
            </li>
            <li className="flex items-center gap-2">
              <Mail size={14} className="text-texte-bleu-doux shrink-0" />
              urielakpa777@gmail.com
            </li>
          </ul>
          <div className="flex items-center gap-3 mt-4">
            <a href="https://www.linkedin.com/in/uriel-akpa-748aa5377?utm_source=share_via&utm_content=profile&utm_medium=member_ios" target="_blank" rel="noreferrer" className="hover:opacity-80 transition-opacity">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <rect width="24" height="24" rx="4" fill="#0A66C2" />
                <path d="M7.5 9.5H5V19H7.5V9.5ZM6.25 8.5C7.08 8.5 7.75 7.83 7.75 7C7.75 6.17 7.08 5.5 6.25 5.5C5.42 5.5 4.75 6.17 4.75 7C4.75 7.83 5.42 8.5 6.25 8.5ZM19 19H16.5V14.25C16.5 12.5 15.5 12 14.75 12C14 12 12.5 12.5 12.5 14.25V19H10V9.5H12.5V10.75C12.92 9.92 14.08 9.25 15.25 9.25C17.5 9.25 19 10.75 19 13.5V19Z" fill="white" />
              </svg>
            </a>
            <a href="#" target="_blank" rel="noreferrer" className="hover:opacity-80 transition-opacity">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <rect width="24" height="24" rx="4" fill="#1877F2" />
                <path d="M16 8H13.5C13 8 12.5 8.5 12.5 9V11H16L15.5 13.5H12.5V20H10V13.5H8V11H10V9C10 7 11.5 5.5 13.5 5.5H16V8Z" fill="white" />
              </svg>
            </a>
          </div>
        </div>

        {/* Logo + description */}
        <div>
          <div className="mb-3">
            <LogOpenData tailleIcone={23} tailleTexte="1.1rem" />
          </div>
          <p className="text-sm text-texte-doux">
            Une plateforme communautaire pour partager et explorer des données ouvertes aux formats CSV, Excel et JSON.
          </p>
          <InscriptionNouveautes />
        </div>

        {/* Navigation */}
        <div>
          <h3 className="text-texte-titre font-semibold mb-3">Navigation</h3>
          <ul className="space-y-2 text-sm">
            <li><Link to="/" className="hover:text-principal">Accueil</Link></li>
            <li><Link to="/donnees" className="hover:text-principal">Données</Link></li>
            <li><Link to="/dashboards" className="hover:text-principal">Dashboards</Link></li>
            <li><button type="button" onClick={ouvrirInstallation} className="hover:text-principal">Installer l’application</button></li>
          </ul>
        </div>

        {/* Catégories */}
        <div>
          <h3 className="text-texte-titre font-semibold mb-3">Catégories</h3>
          <ul className="space-y-2 text-sm">
            <li><Link to="/donnees?categorie=1" className="hover:text-principal">Économie</Link></li>
            <li><Link to="/donnees?categorie=6" className="hover:text-principal">Environnement</Link></li>
            <li><Link to="/donnees?categorie=2" className="hover:text-principal">Santé</Link></li>
            <li><Link to="/donnees?categorie=3" className="hover:text-principal">Éducation</Link></li>
            <li><Link to="/donnees?categorie=7" className="hover:text-principal">Démographie</Link></li>
            <li><Link to="/donnees?categorie=8" className="hover:text-principal">Sport</Link></li>
            <li><Link to="/donnees?categorie=10" className="hover:text-principal">Sécurité & Justice</Link></li>
          </ul>
        </div>

      </div>

      <div className="border-t border-bordure-pied-de-page text-center py-4 text-xs text-texte-discret">
        © {new Date().getFullYear()} OpenData. Tous droits réservés.
      </div>
    </footer>
  )
}