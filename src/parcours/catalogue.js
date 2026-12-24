// ==========================================================
// CATALOGUE DES PARCOURS — des données, pas de logique : ajouter une étape ou un parcours ne demande
// de toucher à aucun parcours existant. Les étapes sont définies une fois et réutilisées.
// Le contexte (ctx) est construit par l'application : voir moteur.js.
// ==========================================================

// Onglets qui existent dans l'application : une cible qui n'en fait pas partie est une erreur (vérifié par un test).
export const ONGLETS_CONNUS = ['dashboard', 'eleves', 'saisie', 'scan', 'enrolement', 'parametres'];

const aDesEleves = (ctx) => Boolean(ctx && ctx.classe && ctx.classe.nbEleves > 0);

export const ETAPES = {
  'preparer-liste': {
    libelle: 'Télécharger la liste de votre classe sur EducMaster',
    phrase: 'Sur EducMaster, téléchargez la liste des élèves de votre classe et gardez le fichier sur votre appareil.',
    phraseEssai: "En mode essai, une classe d'exemple est déjà prête : vous pouvez passer cette étape.",
    manuel: true,
    verifier: aDesEleves,
    bouton: "J'ai mon fichier",
    cible: null,
    secours: "Vous n'avez pas encore le fichier ? Vous pouvez aussi ajouter les élèves un par un, dans « Élèves »."
  },
  'creer-classe': {
    libelle: 'Créer votre classe',
    phrase: 'Choisissez le niveau de votre classe et donnez-lui un nom.',
    phraseEssai: "En mode essai, une classe d'exemple est déjà là. Créer vos propres classes demande un abonnement.",
    verifier: (ctx) => Boolean(ctx && ctx.classe && ctx.classe.id),
    bouton: 'Créer ma classe',
    cible: { onglet: 'eleves', action: 'creer-classe' },
    secours: "La classe n'apparaît pas ? Ouvrez le menu des classes et vérifiez qu'elle est bien sélectionnée."
  },
  'importer-liste': {
    libelle: 'Charger la liste des élèves',
    phrase: "Dans « Élèves », importez le fichier téléchargé depuis EducMaster : toute la liste est chargée d'un coup.",
    phraseEssai: 'En mode essai, la liste importée est limitée à quelques élèves.',
    prerequis: ['creer-classe'],
    blocage: 'dur',
    raisonBlocage: "Créez d'abord votre classe : la liste des élèves sera chargée dedans.",
    verifier: aDesEleves,
    detail: (ctx) => {
      if (!ctx || !ctx.classe) return '';
      const n = ctx.classe.nbEleves || 0;
      return n + (n > 1 ? ' élèves chargés' : ' élève chargé');
    },
    bouton: 'Importer la liste',
    cible: { onglet: 'eleves', action: 'importer-liste' },
    secours: "Le fichier n'est pas reconnu ? Les formats acceptés sont .xlsx, .xls, .csv et .txt. Vérifiez qu'il vient bien d'EducMaster et qu'il n'a pas été modifié. Sinon, ajoutez les élèves un par un."
  },
  scanner: {
    libelle: 'Scanner vos feuilles de notes',
    phrase: "Photographiez vos feuilles, relisez ce que l'application a lu, corrigez si besoin, puis enregistrez les notes.",
    prerequis: ['importer-liste'],
    blocage: 'dur',
    raisonBlocage: "Chargez d'abord la liste de votre classe : la saisie et le scan ne s'ouvrent que lorsque la classe a des élèves.",
    enCours: (ctx) => Boolean(ctx && ctx.scan && (ctx.scan.statut === 'analyzing' || ctx.scan.statut === 'review')),
    evenement: 'scan-applique',
    bouton: 'Ouvrir le scanner',
    cible: { onglet: 'scan' },
    secours: "Une photo est floue ou une note est mal lue ? Reprenez la photo, ou corrigez la note avant d'enregistrer."
  },
  exporter: {
    libelle: 'Exporter vers EducMaster',
    phrase: 'Vérifiez vos notes, puis exportez le fichier à envoyer sur EducMaster.',
    phraseEssai: 'En mode essai, un seul export gratuit est possible.',
    prerequis: ['scanner'],
    blocage: 'doux',
    raisonBlocage: "Enregistrez d'abord vos notes avec le scanner.",
    evenement: 'export-educmaster',
    bouton: 'Exporter',
    cible: { action: 'exporter-educmaster' },
    secours: "L'export est refusé ? Vérifiez que la bonne classe est sélectionnée et que votre abonnement est actif."
  }
};

export const PARCOURS = [
  {
    id: 'saisie-scan',
    titre: 'Saisir les notes par scan',
    objectif: 'Photographier vos feuilles de notes et les enregistrer sans les retaper.',
    etapes: ['preparer-liste', 'creer-classe', 'importer-liste', 'scanner', 'exporter']
  }
];

export const CATALOGUE = { etapes: ETAPES, parcours: PARCOURS };
