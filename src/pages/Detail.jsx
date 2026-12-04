// ═══ LA PAGE D'UN JEU DE DONNÉES (adresse /donnees/:id) ═══
// Démarche :
//   1. lire le jeu, sa catégorie, ses fichiers et le pseudo de son auteur (vue vue_jeux_avec_pseudo)
//   2. lire le rapport fait par le serveur (table analyses) : l'aperçu des premières lignes et le rapport de nettoyage ;
//      tant qu'il n'est pas prêt, RapportEnAttente affiche « en cours » et recharge la page toutes les 30 secondes
//   3. lire la description des colonnes écrite pour le dashboard (table dashboards) : chaque colonne, utilisée ou non, et pourquoi
//   4. trois onglets : Aperçu des données, Rapport de qualité, Colonnes
//   5. le téléchargement : lien public du fichier (Storage) + compteur augmenté (fonction SQL compt_tel)

import { useEffect, useState } from 'react'
import { useParams, Link, useSearchParams } from 'react-router-dom'
import { Download, ArrowLeft, ChartColumnBig } from 'lucide-react'
import { supabase } from '../supabase'

function formaterTaille(octets) {
  if (!octets) return '—'
  if (octets < 1024) return `${octets} o`
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1)} Ko`
  return `${(octets / 1024 / 1024).toFixed(1)} Mo`
}

function RapportEnAttente() {
  useEffect(() => {
    const minuterie = setTimeout(() => { window.location.reload() }, 30000)
    return () => clearTimeout(minuterie)
  }, [])
  return (
    <div className="bg-fond-bleu-clair border border-bordure-bleu-clair rounded-2xl p-5">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-2 h-2 bg-accent-doux rounded-full animate-pulse" />
        <h2 className="font-semibold text-texte-bleu-fonce">Analyse en préparation</h2>
      </div>
      <p className="text-sm text-texte-principal-fonce">
        Ce jeu de données est en cours de traitement. Le rapport sera disponible dans quelques instants — cette page se met à jour automatiquement.
      </p>
    </div>
  )
}

// Onglet 1 : les 10 premières lignes du fichier (enregistrées par le serveur avec le rapport), numérotées comme dans un tableur
function Apercu({ lignes }) {
  if (!lignes?.length) return <p className="text-sm text-texte-doux">L’aperçu n’est pas disponible pour ce jeu de données.</p>
  const premieres = lignes.slice(0, 10)
  const colonnes = Object.keys(premieres[0])
  return (
    <div className="bg-fond border border-bordure rounded-2xl p-5">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead><tr>
            <th className="sticky left-0 bg-fond w-10 px-2 py-2 border-b border-bordure" aria-label="Numéro de ligne" />
            {colonnes.map((c) => <th key={c} className="text-left font-mono text-xs font-semibold text-texte-bleu-vif px-3 py-2 border-b border-bordure whitespace-nowrap">{c}</th>)}
          </tr></thead>
          <tbody>
            {premieres.map((l, i) => (
              <tr key={i}>
                <td className="sticky left-0 bg-fond-doux text-center font-mono text-xs text-texte-discret px-2 py-2 border-b border-bordure-legere">{i + 1}</td>
                {colonnes.map((c) => (
                  <td key={c} className={`px-3 py-2 border-b border-bordure-legere whitespace-nowrap ${typeof l[c] === 'number' ? 'text-right tabular-nums' : ''}`}>
                    {l[c] === null || l[c] === undefined || l[c] === '' ? <span className="text-xs text-texte-discret bg-fond-gris rounded px-1.5">vide</span> : String(l[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// Onglet 2 : le rapport de nettoyage (chiffres et opérations faites)
function Rapport({ rapport }) {
  const { lignes_avant, lignes_apres, lignes_supprimees, nb_colonnes, operations } = rapport
  const chiffres = [[lignes_avant, 'lignes au départ'], [lignes_apres, 'lignes après nettoyage'], [lignes_supprimees, 'lignes supprimées'], [nb_colonnes, 'colonnes']]
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {chiffres.map(([v, t]) => (
          <div key={t} className="bg-fond-doux rounded-xl p-4">
            <p className="text-2xl font-bold text-texte-titre tabular-nums" style={{ fontFamily: 'Sora, system-ui, sans-serif' }}>{v ?? '—'}</p>
            <p className="text-xs text-texte-doux mt-0.5">{t}</p>
          </div>
        ))}
      </div>
      <div className="bg-fond border border-bordure rounded-2xl p-5">
        <h3 className="font-semibold text-texte-titre mb-3">Ce qui a été fait</h3>
        {operations?.length ? (
          <ul className="flex flex-col gap-2.5">
            {operations.map((op, i) => (
              <li key={i} className="grid grid-cols-[22px_1fr] gap-2.5 text-sm text-texte">
                <span className="w-[22px] h-[22px] rounded-full bg-fond-bleu-clair text-principal-survol grid place-items-center text-xs font-bold">✓</span>{op}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-texte-doux">Aucune correction nécessaire : le fichier était déjà propre.</p>}
        <p className="text-xs text-texte-discret mt-3">Les cases vides ne sont jamais remplies : elles ne comptent pas dans les calculs.</p>
      </div>
    </div>
  )
}

// Onglet 3 : toutes les colonnes du jeu, chacune expliquée en langage simple, avec « utilisée » ou « non utilisée » ;
// une colonne non utilisée dit pourquoi (vérification du serveur qui la cite, sinon une raison selon son sens)
function raisonNonUtilisee(c, verifications) {
  const trouvee = (verifications ?? []).find((v) => v.includes(`'${c.nom}'`))
  if (trouvee) return trouvee
  if (c.sens === 'nom') return 'C’est le nom propre de chaque ligne : il sert à repérer une ligne, pas à calculer.'
  if (c.sens === 'identifiant') return 'C’est un code ou un numéro qui identifie une ligne : on ne fait pas de calcul dessus.'
  if (c.sens === 'ignorer') return 'Colonne technique ou sans intérêt pour l’analyse : un code, une valeur identique partout ou une information déjà donnée par une autre colonne.'
  if (c.sens) return 'Elle n’a pas donné de résultat assez parlant pour un graphique de ce dashboard ; elle reste disponible dans les données et dans le chat d’Atlas.'
  return 'Elle n’a pas été retenue pour les graphiques de ce dashboard ; elle reste disponible dans les données et dans le chat d’Atlas.'
}
function Colonnes({ description, verifications }) {
  const colonnes = description?.colonnes ?? []
  if (!colonnes.length) return <p className="text-sm text-texte-doux">La description des colonnes apparaîtra quand le dashboard sera prêt.</p>
  return (
    <div className="bg-fond border border-bordure rounded-2xl p-5 flex flex-col gap-3">
      {description.description_jeu && <p className="text-texte-doux">{description.description_jeu}</p>}
      <h3 className="font-semibold text-texte-titre">Les colonnes du jeu de données ({colonnes.filter((c) => c.gardee).length} utilisées pour l’analyse sur {colonnes.length})</h3>
      <ul className="flex flex-col gap-2">
        {colonnes.map((c) => (
          <li key={c.nom} className="bg-fond-doux rounded-xl px-4 py-3">
            <div className="flex items-center gap-2 flex-wrap">
              <code className={`font-mono text-sm ${c.gardee ? 'text-texte-titre' : 'text-texte-discret'}`}>{c.nom}</code>
              <span className={`text-xs px-2 py-0.5 rounded-full ${c.gardee ? 'bg-fond-bleu-clair text-principal-survol' : 'bg-fond-gris text-texte-discret'}`}>
                {c.gardee ? 'utilisée' : 'non utilisée'}
              </span>
            </div>
            {c.description && <p className="text-sm text-texte mt-1">{c.description}</p>}
            {!c.gardee && <p className="text-sm text-texte-principal-fonce mt-1">Pourquoi : {raisonNonUtilisee(c, verifications)}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}

const ONGLETS = [['apercu', 'Aperçu des données'], ['rapport', 'Rapport de qualité'], ['colonnes', 'Colonnes']]

export default function Detail() {
  const { id } = useParams()
  const [jeu, setJeu] = useState(null)
  const [analyse, setAnalyse] = useState(null)
  const [dashboard, setDashboard] = useState(null)
  // L'onglet est dans l'adresse (?onglet=rapport) : « Retour » revient à l'onglet d'avant
  const [parametres, setParametres] = useSearchParams()
  const onglet = parametres.get('onglet') || 'apercu'
  const setOnglet = (o) => setParametres(o === 'apercu' ? {} : { onglet: o })
  const [chargement, setChargement] = useState(true)

  useEffect(() => {
    async function charger() {
      // 1-3. Le jeu (avec le pseudo de l'auteur), son rapport et la description de ses colonnes, en même temps
      const [{ data: j }, { data: a }, { data: d }] = await Promise.all([
        supabase.from('vue_jeux_avec_pseudo').select('*, categories(nom, description), fichiers(*)').eq('id', id).maybeSingle(),
        supabase.from('analyses').select('statut, resultats').eq('fichier_id', id).maybeSingle(),
        supabase.from('dashboards').select('statut, description:contenu->description, verifications:contenu->verifications').eq('jeu_de_donnees_id', id).maybeSingle(),
      ])
      setJeu(j); setAnalyse(a); setDashboard(d); setChargement(false)
    }
    charger()
  }, [id])

  async function telecharger(fichier) {
    // 5. Lien public du fichier, ouvert dans un nouvel onglet, puis +1 au compteur de téléchargements
    const { data } = supabase.storage.from('jeux-donnees').getPublicUrl(fichier.chemin_stockage)
    window.open(data.publicUrl, '_blank')
    await supabase.rpc('compt_tel', { id_fichier: fichier.id })
  }

  // Le titre de l'onglet (et de la page pour Google) : le titre du jeu
  useEffect(() => { if (jeu?.titre) document.title = `${jeu.titre} · OpenData` }, [jeu])

  if (chargement) return <p className="text-center py-16 text-texte-discret">Chargement...</p>
  if (!jeu) return <p className="text-center py-16 text-texte-discret">Jeu de données introuvable.</p>

  const fichiers = jeu.fichiers ?? []
  const formats = [...new Set(fichiers.map((f) => String(f.format || '').toUpperCase()).filter(Boolean))]
  const taille = fichiers.reduce((acc, f) => acc + (f.taille ?? 0), 0)
  const telechargements = fichiers.reduce((acc, f) => acc + (f.telechargements ?? 0), 0)
  const resultats = analyse?.statut === 'termine' ? analyse.resultats : null
  const rapport = resultats?.rapport
  const apercu = resultats?.apercu ?? resultats?.inspection?.apercu

  return (
    <main className="max-w-6xl mx-auto px-4 py-10">
      <Link to="/donnees" className="flex items-center gap-1 text-sm text-texte-doux hover:text-principal mb-5">
        <ArrowLeft size={16} /> Données{jeu.categories ? ` › ${jeu.categories.nom}` : ''}
      </Link>

      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5 mb-6">
        <div className="flex flex-col gap-2.5 max-w-3xl">
          {jeu.categories && <span className="w-fit font-mono text-xs font-semibold uppercase tracking-wide bg-fond-bleu-clair text-principal-survol px-2 py-1 rounded-md">{jeu.categories.nom}</span>}
          <h1 className="text-3xl md:text-4xl font-bold text-texte-titre leading-tight">{jeu.titre}</h1>
          {jeu.description && <p className="text-texte-doux">{jeu.description}</p>}
          <p className="text-sm text-texte-discret">
            Publié{jeu.pseudo ? <> par <b className="text-texte-secondaire">{jeu.pseudo}</b></> : ''} le {new Date(jeu.cree_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
            {jeu.mis_a_jour_le && jeu.mis_a_jour_le !== jeu.cree_le ? ` · mis à jour le ${new Date(jeu.mis_a_jour_le).toLocaleDateString('fr-FR')}` : ''}
            {formats.length ? ` · ${formats.join(', ')}` : ''} · {formaterTaille(taille)} · ↓ {telechargements} téléchargement{telechargements > 1 ? 's' : ''}
            {jeu.source ? ` · Source : ${jeu.source}` : ''}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap shrink-0">
          <Link to={`/dashboards/${jeu.id}`} className="flex items-center gap-2 bg-principal hover:bg-principal-survol text-texte-inverse px-4 py-2.5 rounded-full text-sm font-semibold">
            <ChartColumnBig size={16} /> Voir le dashboard
          </Link>
          {fichiers.length === 1 ? (
            <button type="button" onClick={() => telecharger(fichiers[0])} className="flex items-center gap-2 border border-bordure bg-fond hover:border-principal hover:text-principal px-4 py-2.5 rounded-full text-sm font-semibold">
              <Download size={16} /> Télécharger
            </button>
          ) : fichiers.length > 1 && (
            <a href="#fichiers" className="flex items-center gap-2 border border-bordure bg-fond hover:border-principal hover:text-principal px-4 py-2.5 rounded-full text-sm font-semibold">
              <Download size={16} /> Télécharger
            </a>
          )}
        </div>
      </div>

      {/* Les trois onglets */}
      <div className="flex gap-1 border-b border-bordure mb-5 overflow-x-auto" role="tablist">
        {ONGLETS.map(([cle, titre]) => (
          <button key={cle} type="button" role="tab" aria-selected={onglet === cle} onClick={() => setOnglet(cle)}
            className={`px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px ${onglet === cle ? 'border-principal text-texte-titre' : 'border-transparent text-texte-doux hover:text-texte'}`}>
            {titre}
          </button>
        ))}
      </div>
      <div className="mb-10">
        {!rapport && onglet !== 'colonnes' ? <RapportEnAttente />
          : onglet === 'apercu' ? <Apercu lignes={apercu} />
          : onglet === 'rapport' ? <Rapport rapport={rapport} />
          : <Colonnes description={dashboard?.description} verifications={dashboard?.verifications} />}
      </div>

      {/* Les fichiers (un jeu peut exister en plusieurs formats) */}
      {fichiers.length > 1 && (
        <>
          <h2 id="fichiers" className="font-bold text-texte-titre mb-3">Fichiers disponibles</h2>
          <div className="space-y-3 mb-8">
            {fichiers.map((fichier) => (
              <div key={fichier.id} className="bg-fond border border-bordure rounded-2xl p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-texte-titre text-sm">{fichier.nom_fichier}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-texte-discret mt-1">
                    <span className="bg-fond-bleu-clair text-principal-survol px-2 py-0.5 rounded uppercase font-medium">{fichier.format}</span>
                    <span className="whitespace-nowrap">{formaterTaille(fichier.taille)}</span>
                    <span className="whitespace-nowrap">{fichier.telechargements ?? 0} téléchargements</span>
                  </div>
                </div>
                <button onClick={() => telecharger(fichier)} className="flex items-center gap-1 bg-principal hover:bg-principal-survol text-texte-inverse text-sm px-4 py-2 rounded-full shrink-0">
                  <Download size={16} /> Télécharger
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  )
}
