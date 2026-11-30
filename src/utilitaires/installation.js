// Rouvre les explications d'installation sur téléphone (utilisé par le lien « Installer l'application » du pied de page)
export function ouvrirInstallation() { window.dispatchEvent(new Event('ouvrir-installation')) }
