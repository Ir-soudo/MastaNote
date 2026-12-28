// ==========================================================
// FUSION DES CONFIRMATIONS — fonction pure.
// Une étape manuelle (« J'ai mon fichier ») se confirme AVANT que la classe existe : sa confirmation est rangée par parcours,
// sans classe. Cette fonction l'ajoute à la progression de la classe courante pour que l'étape reste validée.
// ==========================================================
import { cleProgression, normaliserProgression } from './moteur.js';

export function fusionnerConfirmations(parcoursListe, progressions, classeId) {
  const base = progressions && typeof progressions === 'object' ? progressions : {};
  const resultat = { ...base };
  (Array.isArray(parcoursListe) ? parcoursListe : []).forEach((p) => {
    if (!p || typeof p.id !== 'string') return;
    const globale = normaliserProgression(base[cleProgression(p.id, '')]);
    if (globale.confirmees.length === 0) return;
    const cle = cleProgression(p.id, classeId);
    const locale = normaliserProgression(base[cle]);
    locale.confirmees = Array.from(new Set(locale.confirmees.concat(globale.confirmees)));
    resultat[cle] = locale;
  });
  return resultat;
}
