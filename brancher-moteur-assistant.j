// ==========================================================
// SCRIPT À USAGE UNIQUE : raccorde le moteur de l'assistant (assistant-moteur.js) à server.js. server.js SEULEMENT.
//   node brancher-moteur-assistant.js --verifier   : contrôle seulement, n'écrit RIEN
//   node brancher-moteur-assistant.js              : applique ce qui manque
// Ce qui est déjà présent est reconnu et ignoré : le script peut être relancé sans risque.
// Chaque repère manquant doit être trouvé EXACTEMENT UNE FOIS ; sinon, RIEN n'est écrit.
// Copie de l'original : /tmp/server.avant-moteur.js. À supprimer après usage (ne pas l'enregistrer dans Git).
//
// Retour arrière sans toucher au code : variable ASSISTANT_MOTEUR=ancien sur le backend (puis redémarrage).
// ==========================================================
import fs from 'node:fs';

const SEULEMENT_VERIFIER = process.argv.includes('--verifier');
const FICHIER = 'server.js';

const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const motif = (ancre) => new RegExp(ancre.trim().split(/\s+/).map(echapper).join('\\s+'), 'g');
const compter = (texte, ancre) => (texte.match(motif(ancre)) || []).length;

// (aucun accent grave ni « dollar accolade » dans ce bloc : il est inséré tel quel dans server.js)
const BLOC_MOTEUR = String.raw`// ==================================================================
// ASSISTANT — moteur : réponse progressive, mémoire des questions, plafonds, repli entre les clés (voir assistant-moteur.js)
// ==================================================================
const moteurAssistant = creerMoteurAssistant({
  apiBase: GEMINI_API_BASE,
  modele: GEMINI_MODEL,
  construireContenus: buildGeminiContents,
  construirePrompt: buildAssistantSystemPrompt,
  identifier: async (req) => {
    const auth = await verifierJeton(extraireJeton(req));
    return auth && auth.etat === 'valide' ? auth.uid : '';
  }
});

// Point de contrôle réservé à l'administrateur : état des clés (jamais les clés elles-mêmes), mémoire, compteurs.
app.get('/api/assistant/etat', async (req, res) => {
  let auth;
  try {
    auth = await verifierJeton(extraireJeton(req));
  } catch (err) {
    return res.status(503).json({ error: 'Vérification momentanément indisponible.' });
  }
  if (!auth || auth.etat !== 'valide' || !ADMIN_UIDS.includes(auth.uid)) {
    return res.status(403).json({ error: 'Accès réservé.' });
  }
  return res.json(moteurAssistant.etat());
});

`;

const MODIFICATIONS = [
  {
    nom: '(W1) import du moteur',
    dejaFait: /from\s+'\.\/assistant-moteur\.js'/,
    ancre: "import { compterLicences, creerCache } from './statistiques.js';",
    remplacement: "import { compterLicences, creerCache } from './statistiques.js';\nimport { creerMoteurAssistant } from './assistant-moteur.js';"
  },
  {
    nom: '(W2) création du moteur et point de contrôle administrateur',
    dejaFait: /const\s+moteurAssistant\s*=\s*creerMoteurAssistant\(/,
    ancre: "app.post('/api/assistant', async (req, res) => {",
    remplacement: BLOC_MOTEUR + "app.post('/api/assistant', async (req, res) => {"
  },
  {
    nom: '(W3) la route utilise le nouveau moteur (retour possible par ASSISTANT_MOTEUR=ancien)',
    dejaFait: /moteurAssistant\.repondre/,
    ancre: 'return await repondreEnContinu(req, res, messages, context);',
    remplacement: "return await (process.env.ASSISTANT_MOTEUR === 'ancien' ? repondreEnContinu : moteurAssistant.repondre)(req, res, messages, context);"
  }
];

const original = fs.readFileSync(FICHIER, 'utf8');
const crlf = original.includes('\r\n');
const adapter = (s) => (crlf ? s.replace(/\r?\n/g, '\r\n') : s);

let texte = original;
const problemes = [];
const etats = [];
let aAppliquer = 0;
for (const m of MODIFICATIONS) {
  if (m.dejaFait.test(texte)) {
    etats.push(`${m.nom} : déjà présent, ignoré`);
    continue;
  }
  const n = compter(texte, m.ancre);
  if (n !== 1) {
    problemes.push(`${m.nom} : ${n} occurrence(s) du repère trouvée(s) au lieu d'une seule`);
    continue;
  }
  texte = texte.replace(motif(m.ancre), () => adapter(m.remplacement));
  etats.push(`${m.nom} : à appliquer`);
  aAppliquer += 1;
}

etats.forEach((e) => console.log(' - ' + e));

if (problemes.length > 0) {
  console.log('AUCUNE MODIFICATION ÉCRITE. Points à vérifier :');
  problemes.forEach((p) => console.log(' - ' + p));
  process.exit(1);
}

if (aAppliquer === 0) {
  console.log('RIEN À FAIRE : tout est déjà présent dans server.js.');
  process.exit(0);
}

if (SEULEMENT_VERIFIER) {
  console.log(`VÉRIFICATION RÉUSSIE : ${aAppliquer} modification(s) à appliquer, repères trouvés une seule fois. Rien n'a été écrit.`);
  process.exit(0);
}

fs.writeFileSync('/tmp/server.avant-moteur.js', original);
fs.writeFileSync(FICHIER, texte);
console.log(`OK : ${aAppliquer} modification(s) appliquée(s) à ${FICHIER}. Copie de l'original : /tmp/server.avant-moteur.js`);