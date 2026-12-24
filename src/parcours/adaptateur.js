// ==========================================================
// ADAPTATEUR — construit le contexte du moteur de parcours à partir des données de l'application.
// Fonctions pures : rien ici ne modifie l'application, rien n'écrit dans le stockage.
// ==========================================================

const nombreEleves = (classe) => (classe && Array.isArray(classe.eleves) ? classe.eleves.length : 0);

/**
 * Choisit la classe sur laquelle porte le parcours.
 *  - En mode essai, la classe d'exemple compte : c'est la seule disponible.
 *  - Pour un abonné, la classe d'exemple ne compte pas. Si elle est sélectionnée et qu'il existe une vraie classe,
 *    on prend la première vraie classe ; le champ « selectionnee » vaut alors faux : il faudra la sélectionner avant d'agir.
 * Renvoie { id, nom, niveau, nbEleves, selectionnee } ou null.
 */
export function classeDuParcours({ classes, selectedClassId, trialClassId, isTrial }) {
  const liste = Array.isArray(classes) ? classes.filter((c) => c && typeof c === 'object' && c.id !== undefined) : [];
  const choisie = liste.find((c) => c.id === selectedClassId) || null;
  const aGarder = (c) => Boolean(isTrial) || c.id !== trialClassId;
  let classe = choisie && aGarder(choisie) ? choisie : null;
  if (!classe) classe = liste.find(aGarder) || null;
  if (!classe) return null;
  return {
    id: classe.id,
    nom: String(classe.nom || ''),
    niveau: String(classe.niveau || ''),
    nbEleves: nombreEleves(classe),
    selectionnee: classe.id === selectedClassId
  };
}

/** Contexte lu par les étapes : { abonnement, classe, scan: { statut } }. */
export function construireContexte({ classes, selectedClassId, trialClassId, abonnement, scanStatus }) {
  return {
    abonnement: typeof abonnement === 'string' ? abonnement : '',
    classe: classeDuParcours({ classes, selectedClassId, trialClassId, isTrial: abonnement === 'demo' }),
    scan: { statut: typeof scanStatus === 'string' ? scanStatus : 'idle' }
  };
}
