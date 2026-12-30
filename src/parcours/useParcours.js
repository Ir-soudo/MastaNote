import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATALOGUE } from './catalogue.js';
import { construireContexte } from './adaptateur.js';
import { fusionnerConfirmations } from './fusion.js';
import { parcoursActifs } from './activation.js';
import {
  chargerProgressions,
  cleProgression,
  confirmerEtape,
  enregistrerEvenement,
  evaluerTous,
  noterEtapeCourante,
  progressionVide,
  sauverProgressions
} from './moteur.js';

// Interrupteur : visibles pour tous si VITE_PARCOURS vaut true, 1, on ou oui à la construction du site ;
// sinon seulement sur l'appareil où l'on a ouvert l'adresse avec ?parcours=1 (?parcours=0 les éteint).
const DRAPEAU_BUILD = /^(1|true|on|oui|yes)$/i.test(String(import.meta.env.VITE_PARCOURS || ''));
export const PARCOURS_ACTIF = parcoursActifs({
  drapeauBuild: DRAPEAU_BUILD,
  recherche: typeof window !== 'undefined' ? window.location.search : '',
  stockage: stockageLocal()
});

function stockageLocal() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch (e) {
    return null;
  }
}

/**
 * Branchement React du moteur de parcours. Toutes les données sont lues, jamais modifiées.
 * Les confirmations manuelles sont rangées par parcours (clé sans classe) ; les événements et la dernière étape, par classe.
 */
export function useParcours({ classes, selectedClassId, trialClassId, abonnement, scanStatus, notes, cleStockage }) {
  const [progressions, setProgressions] = useState({});
  const ref = useRef({});

  useEffect(() => {
    if (!PARCOURS_ACTIF) return;
    const lues = chargerProgressions(stockageLocal(), cleStockage);
    ref.current = lues;
    setProgressions(lues);
  }, [cleStockage]);

  const contexte = useMemo(
    () => construireContexte({ classes, selectedClassId, trialClassId, abonnement, scanStatus, notes }),
    [classes, selectedClassId, trialClassId, abonnement, scanStatus, notes]
  );
  const classeId = contexte.classe ? contexte.classe.id : '';

  const evaluations = useMemo(() => {
    if (!PARCOURS_ACTIF) return [];
    return evaluerTous(CATALOGUE, contexte, fusionnerConfirmations(CATALOGUE.parcours, progressions, classeId), classeId);
  }, [contexte, progressions, classeId]);

  const mettreAJour = useCallback(
    (classeCible, filtre, fonction) => {
      if (!PARCOURS_ACTIF) return;
      const suivant = { ...ref.current };
      CATALOGUE.parcours.filter(filtre).forEach((p) => {
        const cle = cleProgression(p.id, classeCible);
        suivant[cle] = fonction(suivant[cle], p);
      });
      ref.current = suivant;
      setProgressions(suivant);
      sauverProgressions(stockageLocal(), cleStockage, suivant);
    },
    [cleStockage]
  );

  const contient = (idEtape) => (p) => p.etapes.indexOf(idEtape) !== -1;

  const confirmer = useCallback(
    (idEtape) => mettreAJour('', contient(idEtape), (prog) => confirmerEtape(prog, idEtape)),
    [mettreAJour]
  );

  const noterEtape = useCallback(
    (idEtape) => mettreAJour(classeId, contient(idEtape), (prog) => noterEtapeCourante(prog, idEtape)),
    [mettreAJour, classeId]
  );

  const evenement = useCallback(
    (nom, classeCible) => {
      const cible = classeCible === undefined ? classeId : classeCible;
      if (!cible) return;
      mettreAJour(
        cible,
        (p) => p.etapes.some((id) => CATALOGUE.etapes[id] && CATALOGUE.etapes[id].evenement === nom),
        (prog) => enregistrerEvenement(prog, nom)
      );
    },
    [mettreAJour, classeId]
  );

  const reinitialiser = useCallback(
    (parcoursId) => {
      mettreAJour(classeId, (p) => p.id === parcoursId, () => progressionVide());
      mettreAJour('', (p) => p.id === parcoursId, () => progressionVide());
    },
    [mettreAJour, classeId]
  );

  const toutReinitialiser = useCallback(() => {
    ref.current = {};
    setProgressions({});
    try {
      const stockage = stockageLocal();
      if (stockage) stockage.removeItem(cleStockage);
    } catch (e) {
      /* stockage indisponible : rien à effacer */
    }
  }, [cleStockage]);

  return { actif: PARCOURS_ACTIF, evaluations, classeVisee: contexte.classe, confirmer, noterEtape, evenement, reinitialiser, toutReinitialiser };
}
