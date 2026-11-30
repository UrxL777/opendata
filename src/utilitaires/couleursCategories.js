// Les couleurs des cartes de chaque catégorie (fond, texte, rond décoratif), dans les tons d'OpenData.
// Une catégorie qui n'est pas dans la liste prend une couleur de la palette, toujours la même pour un même nom.

const COULEURS = {
  'Agriculture': ['#fff1e7', '#7a3209', '#f7b48b'],
  'Culture': ['#fdf3d9', '#6b4a05', '#f2cf72'],
  'Démographie': ['#f2edfc', '#3e2683', '#c9b8f1'],
  'Économie': ['#e8621b', '#ffffff', '#f39a62'],
  'Éducation': ['#e6f5ee', '#145a40', '#9fd8bf'],
  'Énergie': ['#6a46c2', '#ffffff', '#9a7ce0'],
  'Environnement': ['#e6f5ee', '#145a40', '#9fd8bf'],
  'Santé': ['#fdecea', '#8a2620', '#f3a7a1'],
  'Sécurité & Justice': ['#eceff3', '#26313d', '#b8c2cc'],
  'Sport': ['#e7f3fb', '#14476b', '#9cc9e8'],
  'Transport': ['#fff6e0', '#6b4405', '#f2c46d'],
}
const PALETTE = Object.values(COULEURS)

export function couleursCategorie(nom = '') {
  if (COULEURS[nom]) return COULEURS[nom]
  const n = [...nom].reduce((a, c) => a + c.charCodeAt(0), 0)
  return PALETTE[n % PALETTE.length]
}
