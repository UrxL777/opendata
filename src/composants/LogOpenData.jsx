// ═══ LE LOGO D'OPENDATA (icône + nom), réutilisé dans le menu et le pied de page ═══

export default function LogOpenData({ tailleIcone = 26, tailleTexte = '1.25rem', couleurTexte = '#1d1a16', mode = 'clair', afficherTexte = true }) {
  // Le logo est orange (la couleur d'OpenData) ; en mode sombre, des oranges plus clairs
  const c = mode === 'sombre'
    ? { anneau: '#f39a62', barre1: '#f7c3a3', barre2: '#ffe4d2', barre3: '#f7c3a3' }
    : { anneau: '#e8621b', barre1: '#f7c3a3', barre2: '#e8621b', barre3: '#f39a62' }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline' }}>
      <svg xmlns="http://www.w3.org/2000/svg" width={tailleIcone} height={tailleIcone} viewBox="0 0 32 32" fill="none" style={{ flexShrink: 0 }}>
        <circle cx="16" cy="16" r="13" stroke={c.anneau} strokeWidth="2.5" fill="none" />
        <rect x="9" y="18" width="3.5" height="6" rx="1" fill={c.barre1} />
        <rect x="14.25" y="12" width="3.5" height="12" rx="1" fill={c.barre2} />
        <rect x="19.5" y="14.5" width="3.5" height="9.5" rx="1" fill={c.barre3} />
      </svg>
      {afficherTexte && (
        <span style={{ fontFamily: '"Sora", system-ui, sans-serif', fontWeight: 700, fontSize: tailleTexte, letterSpacing: '-0.02em', color: couleurTexte, lineHeight: 1 }}>
          penData
        </span>
      )}
    </span>
  )
}