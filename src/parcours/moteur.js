// ==========================================================
// MOTEUR DE PARCOURS GUIDÉS — logique pure : aucun écran, aucune dépendance, aucun accès direct au navigateur.
//
// Un PARCOURS est une liste d'identifiants d'ÉTAPES ; les étapes sont définies une seule fois dans un REGISTRE (catalogue.js)
// et peuvent donc servir à plusieurs parcours. Tout identifiant inconnu est ignoré.
//
// Définition d'une étape (tous les champs sont facultatifs sauf libelle et phrase) :
//   libelle, phrase, phraseEssai (affichée à la place de phrase en mode essai), bouton, secours, detail(ctx) -> texte,
//   prerequis: [ids], blocage: 'doux' (défaut : on peut continuer quand même) | 'dur', raisonBlocage,
//   verifier(ctx) -> vrai si l'étape est faite d'après les données réelles,
//   evenement: nom d'un événement qui, une fois enregistré, valide l'étape,
//   manuel: vrai si l'utilisateur peut la confirmer lui-même, enCours(ctx) -> vrai si l'étape est commencée,
//   cible: { onglet?, action? } (où envoyer l'utilisateur).
//
// Contexte ctx fourni par l'application (lecture seule), par exemple :
//   { abonnement: 'demo' | 'actif', classe: null | { id, niveau, nbEleves }, scan: { statut } }
//
// Progression (sauvée par compte, une par parcours et par classe) :
//   { version, confirmees: [ids], evenements: { nom: horodatage }, derniere: id | null, maj: horodatage }
// ==========================================================

export const STATUT = Object.freeze({ TERMINE: 'termine', EN_COURS: 'en-cours', A_FAIRE: 'a-faire', BLOQUE: 'bloque' });
export const VERSION_PROGRESSION = 1;
const MAX_PROGRESSIONS = 50;
const NOMS_INTERDITS = ['__proto__', 'constructor', 'prototype'];

const idValide = (x) => typeof x === 'string' && x.length > 0 && x.length <= 80 && NOMS_INTERDITS.indexOf(x) === -1;
const possede = (objet, cle) => Object.prototype.hasOwnProperty.call(objet, cle);

// Appelle une fonction fournie par le catalogue ; si elle manque ou plante, on renvoie la valeur par défaut.
function appel(fonction, ctx, defaut) {
  if (typeof fonction !== 'function') return defaut;
  try {
    const valeur = fonction(ctx);
    return valeur === undefined ? defaut : valeur;
  } catch (e) {
    return defaut;
  }
}

export function progressionVide() {
  return { version: VERSION_PROGRESSION, confirmees: [], evenements: {}, derniere: null, maj: 0 };
}

/** Rend une progression sûre, quelle que soit la valeur lue (stockage abîmé, ancienne version…). Renvoie toujours un nouvel objet. */
export function normaliserProgression(brut) {
  const p = progressionVide();
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return p;
  if (Array.isArray(brut.confirmees)) p.confirmees = Array.from(new Set(brut.confirmees.filter(idValide)));
  if (brut.evenements && typeof brut.evenements === 'object' && !Array.isArray(brut.evenements)) {
    for (const [nom, t] of Object.entries(brut.evenements)) {
      if (idValide(nom) && Number.isFinite(t)) p.evenements[nom] = t;
    }
  }
  p.derniere = idValide(brut.derniere) ? brut.derniere : null;
  p.maj = Number.isFinite(brut.maj) ? brut.maj : 0;
  return p;
}

export function confirmerEtape(progression, id, maintenant = Date.now()) {
  const p = normaliserProgression(progression);
  if (!idValide(id)) return p;
  if (p.confirmees.indexOf(id) === -1) p.confirmees = p.confirmees.concat([id]);
  p.derniere = id;
  p.maj = maintenant;
  return p;
}

export function enregistrerEvenement(progression, nom, maintenant = Date.now()) {
  const p = normaliserProgression(progression);
  if (!idValide(nom)) return p;
  p.evenements[nom] = maintenant;
  p.maj = maintenant;
  return p;
}

/** Mémorise l'étape où l'utilisateur se trouve, pour la reprise. */
export function noterEtapeCourante(progression, id, maintenant = Date.now()) {
  const p = normaliserProgression(progression);
  if (!idValide(id)) return p;
  p.derniere = id;
  p.maj = maintenant;
  return p;
}

/** Clé d'une progression : un parcours, pour une classe. Seuls les caractères sûrs sont conservés. */
export function cleProgression(parcoursId, classeId) {
  const nettoyer = (valeur, defaut) => {
    const texte = String(valeur === undefined || valeur === null ? '' : valeur).replace(/[^a-z0-9_-]/gi, '');
    return texte || defaut;
  };
  return nettoyer(parcoursId, 'parcours') + ':' + nettoyer(classeId, 'sans-classe');
}

/**
 * Évalue un parcours : l'état de chaque étape, l'étape à proposer, l'avancement.
 *   parcours : { id, titre, objectif, etapes: [ids] }   registre : { id: définition d'étape }
 */
export function evaluerParcours(parcours, registre, ctx, progression) {
  const prog = normaliserProgression(progression);
  const contexte = ctx && typeof ctx === 'object' ? ctx : {};
  const reg = registre && typeof registre === 'object' ? registre : {};
  const essai = contexte.abonnement === 'demo';
  const liste = parcours && Array.isArray(parcours.etapes) ? parcours.etapes : [];
  const ids = liste.filter((id, i) => typeof id === 'string' && possede(reg, id) && liste.indexOf(id) === i);

  const memo = new Map();
  const estSatisfaite = (id) => {
    if (memo.has(id)) return memo.get(id);
    const e = reg[id];
    const fait =
      Boolean(appel(e.verifier, contexte, false)) ||
      Boolean(e.evenement && prog.evenements[e.evenement]) ||
      Boolean(e.manuel && prog.confirmees.indexOf(id) !== -1);
    memo.set(id, fait);
    return fait;
  };

  // Vrai si on peut revenir de « depart » à « cible » en suivant les prérequis (c'est un cycle).
  const atteint = (depart, cible, vus) => {
    if (depart === cible) return true;
    if (vus.has(depart) || !possede(reg, depart)) return false;
    vus.add(depart);
    const pre = Array.isArray(reg[depart].prerequis) ? reg[depart].prerequis : [];
    return pre.some((p) => atteint(p, cible, vus));
  };

  const manquants = (id) => {
    const pre = Array.isArray(reg[id].prerequis) ? reg[id].prerequis : [];
    return pre.filter((p) => possede(reg, p) && ids.indexOf(p) !== -1 && p !== id && !atteint(p, id, new Set()) && !estSatisfaite(p));
  };

  const etapes = ids.map((id, index) => {
    const e = reg[id];
    const termine = estSatisfaite(id);
    const bloquantes = termine ? [] : manquants(id);
    let statut = STATUT.A_FAIRE;
    if (termine) statut = STATUT.TERMINE;
    else if (bloquantes.length > 0) statut = STATUT.BLOQUE;
    else if (appel(e.enCours, contexte, false)) statut = STATUT.EN_COURS;
    return {
      id,
      numero: index + 1,
      libelle: e.libelle || id,
      phrase: (essai && e.phraseEssai ? e.phraseEssai : e.phrase) || '',
      detail: String(appel(e.detail, contexte, '') || ''),
      statut,
      manuel: Boolean(e.manuel),
      bouton: e.bouton || 'Continuer',
      cible: e.cible || null,
      secours: e.secours || '',
      bloquantes,
      raisonBlocage: bloquantes.length > 0 ? e.raisonBlocage || '' : '',
      passageLibre: bloquantes.length > 0 ? e.blocage !== 'dur' : true
    };
  });

  const restantes = etapes.filter((s) => s.statut !== STATUT.TERMINE);
  const memoire = restantes.find((s) => s.id === prog.derniere && s.statut !== STATUT.BLOQUE);
  const courante = (memoire || restantes.find((s) => s.statut !== STATUT.BLOQUE) || restantes[0] || {}).id || null;
  const termines = etapes.length - restantes.length;
  return {
    id: parcours && parcours.id,
    titre: (parcours && parcours.titre) || '',
    objectif: (parcours && parcours.objectif) || '',
    etapes,
    courante,
    termines,
    total: etapes.length,
    pourcentage: etapes.length > 0 ? Math.round((termines * 100) / etapes.length) : 0,
    complet: etapes.length > 0 && termines === etapes.length,
    reinitialisable: ids.some((id) => Boolean(reg[id].evenement))
  };
}

/** Évalue tous les parcours d'un catalogue pour une classe. Un parcours sans aucune étape connue est ignoré. */
export function evaluerTous(catalogue, ctx, progressions, classeId) {
  const parcours = catalogue && Array.isArray(catalogue.parcours) ? catalogue.parcours : [];
  const registre = catalogue && catalogue.etapes ? catalogue.etapes : {};
  const toutes = progressions && typeof progressions === 'object' ? progressions : {};
  return parcours
    .filter((p) => p && typeof p.id === 'string')
    .map((p) => evaluerParcours(p, registre, ctx, toutes[cleProgression(p.id, classeId)]))
    .filter((evaluation) => evaluation.total > 0);
}

function limiter(progressions) {
  const entrees = Object.entries(progressions && typeof progressions === 'object' ? progressions : {})
    .filter(([cle]) => typeof cle === 'string' && cle.length <= 120 && NOMS_INTERDITS.indexOf(cle) === -1)
    .map(([cle, p]) => [cle, normaliserProgression(p)]);
  entrees.sort((a, b) => b[1].maj - a[1].maj);
  const resultat = {};
  entrees.slice(0, MAX_PROGRESSIONS).forEach(([cle, p]) => {
    resultat[cle] = p;
  });
  return resultat;
}

/** Lit les progressions dans un stockage (localStorage ou équivalent). Renvoie {} si rien n'est lisible. */
export function chargerProgressions(stockage, cle) {
  try {
    const brut = stockage && typeof stockage.getItem === 'function' ? stockage.getItem(cle) : null;
    if (!brut) return {};
    const objet = JSON.parse(brut);
    if (!objet || typeof objet !== 'object' || Array.isArray(objet)) return {};
    return limiter(objet);
  } catch (e) {
    return {};
  }
}

/** Écrit les progressions (les 50 plus récentes). Renvoie faux si le stockage refuse. */
export function sauverProgressions(stockage, cle, progressions) {
  try {
    stockage.setItem(cle, JSON.stringify(limiter(progressions)));
    return true;
  } catch (e) {
    return false;
  }
}
