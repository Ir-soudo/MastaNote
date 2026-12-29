// ==========================================================
// ACTIVATION DES PARCOURS — fonction pure : décide si les parcours guidés sont visibles dans CE navigateur.
//  - drapeauBuild (VITE_PARCOURS à la construction du site) : visibles pour tout le monde.
//  - adresse avec ?parcours=1 : visibles sur cet appareil seulement, et mémorisé ; ?parcours=0 : éteint et oublié.
// ==========================================================

export const CLE_ACTIVATION = 'mastanote:parcours-actif';

export function parcoursActifs({ drapeauBuild, recherche, stockage }) {
  if (drapeauBuild) return true;
  let valeur = null;
  try {
    valeur = new URLSearchParams(typeof recherche === 'string' ? recherche : '').get('parcours');
  } catch (e) {
    valeur = null;
  }
  try {
    if (valeur === '1' && stockage) stockage.setItem(CLE_ACTIVATION, '1');
    if (valeur === '0' && stockage) stockage.removeItem(CLE_ACTIVATION);
  } catch (e) {
    /* stockage indisponible : l'activation ne dure que le temps de cette page */
  }
  if (valeur === '1') return true;
  if (valeur === '0') return false;
  try {
    return Boolean(stockage && stockage.getItem(CLE_ACTIVATION) === '1');
  } catch (e) {
    return false;
  }
}
