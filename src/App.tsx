import React, { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import AuthProvider, { AuthScreen, useAuth } from './AuthGate';
import { getAuthHeaders } from './firebase';
import PhoneMockup from './PhoneMockup';
import ReportsModule from './reports/ReportsModule';
import AffiliationPanel, { AFFILIATION_ACTIVE } from './AffiliationPanel';
import StudioPhotos, { STUDIO_PHOTO_ACTIVE } from './photos/StudioPhotos';
import { Camera as IconeStudioPhoto } from 'lucide-react';
import { Share2 as IconeAffiliation } from 'lucide-react';
import CloudBackupCard from './cloud/CloudBackupCard';
import PanneauParcours from './parcours/PanneauParcours';
import { useParcours } from './parcours/useParcours';
import {
  BookOpen, Users, Plus, Download, Mic, MicOff, CheckCircle, CreditCard,
  TrendingUp, Award, AlertTriangle, FileSpreadsheet, Trash2, ChevronRight,
  ArrowLeft, Settings, Lock, Check, Camera, Sparkles, Image as ImageIcon,
  RotateCcw, Upload, Library, GraduationCap, Bot, Send,
  Menu, X, MoreVertical, ChevronDown, Layers, Wand2, Paperclip, LogOut
} from 'lucide-react';

// ==========================================================
// CONFIGURATION
// ==========================================================

// --- MATIÈRES : l'ORDRE de ce tableau est l'ordre EXACT des colonnes du modèle officiel
// EducMaster. Il sert de source unique pour l'affichage, la saisie, le scanner et l'export.
// "exportLabel" = libellé exact du modèle EducMaster (coquilles comprises).
const MATIERES_PRIMAIRE = [
  { id: 'dictee', label: 'Dictée', short: 'Dictée', exportLabel: 'Dictée' },
  { id: 'maths', label: 'Mathématiques', short: 'Math', exportLabel: 'Math' },
  { id: 'expression_ecrite', label: 'Expression écrite', short: 'Exp. Écrite', exportLabel: 'Expresion écrite' },
  { id: 'comprehension', label: "Compréhension de l'écrit", short: 'Compréh.', exportLabel: "Compréhension de l'écrit" },
  { id: 'est', label: 'EST (Edu. Scien. & Tech.)', short: 'EST', exportLabel: 'EST' },
  { id: 'es', label: 'ES (Edu. Sociale)', short: 'ES', exportLabel: 'ES' },
  { id: 'ea_oral', label: 'EA (Oral)', short: 'EA Oral', exportLabel: 'EA (Oral)' },
  { id: 'ea_dessin', label: 'EA (Dessin/Couture)', short: 'EA Dessin', exportLabel: 'EA (Déssin/Couture)' },
  { id: 'eps', label: 'EPS (Edu. Phys. & Sportive)', short: 'EPS', exportLabel: 'EPS' }
];

// Sous-en-têtes du modèle EducMaster le plus récent (08/2026). Si EducMaster exige
// "Note perfectionnement", changez uniquement cette ligne.
const EDUCMASTER_SUBHEADERS = { note: 'Note obtenue', perf: 'Note perf.' };

const CLASSES_PRIMAIRE = ['CI', 'CP', 'CE1', 'CE2', 'CM1', 'CM2'];

const EVALUATIONS = [
  { id: 'sommative1', label: 'Évaluation Sommative 1', short: 'Sommative 1' },
  { id: 'sommative2', label: 'Évaluation Sommative 2', short: 'Sommative 2' },
  { id: 'sommative3', label: 'Évaluation Sommative 3', short: 'Sommative 3' },
  { id: 'formative1', label: 'Évaluation Formative 1', short: 'Formative 1' }
];

// --- NOTE TOTALE = note de composition + note de performance (perfectionnement) ≤ PERF_MAX ---
const PERF_MAX = 2;

// RÈGLE ABSOLUE : le perfectionnement n'est accordé que si la note obtenue atteint ce seuil (sur 20).
// Sous ce seuil, tout le total va dans la note obtenue et le perfectionnement vaut 0.
const PERF_MIN_NOTE = 10;

// Captures d'écran jointes à l'assistant (par message)
const ASSISTANT_MAX_IMAGES = 3;

const VENTILATION_STRATEGIES = [
  { id: 'proportionnelle', label: 'Proportionnelle (recommandé)' },
  { id: 'max', label: 'Perf. maximale (2 pts)' },
  { id: 'zero', label: 'Sans perf. (tout en note)' }
];

const MAX_SCAN_FILES = 5;

// Nombre d'images analysées en même temps (limite les rafales vers l'API gratuite de Google)
const SCAN_CONCURRENCY = 2;

// Rôle d'une image dans le registre : détection automatique ou choix manuel
const SCAN_ROLES = [
  { id: 'auto', label: 'Auto-détection' },
  { id: 'referentiel', label: 'Page de garde (noms)' },
  { id: 'notes', label: 'Page de notes' }
];

// --- CLASSE D'ESSAI (démo permanente, hors quota des classes créées) ---
const TRIAL_CLASS_ID = 'class-1';
const TRIAL_CLASS_MAX_ELEVES = 5;

const ABONNEMENT_PLANS = [
  {
    id: '1an', label: '1 An', tagline: 'Formule Découverte', duree_mois: 12, prix: 1500,
    chariowProductId: 'prd_z2kjla30',
    chariowCheckoutUrl: 'https://soudoboutik-ebook.mychariow.shop/prd_z2kjla30/checkout',
    premiumFiches: false,
    avantages: ['Export illimité EducMaster CSV', 'Saisie Vocale et Scanner IA illimités', 'Support technique par e-mail']
  },
  {
    id: '3ans', label: '3 Ans', tagline: 'Formule Sérénité', duree_mois: 36, prix: 3000,
    chariowProductId: 'prd_6duiuhl1',
    chariowCheckoutUrl: 'https://soudoboutik-ebook.mychariow.shop/prd_6duiuhl1/checkout',
    premiumFiches: false,
    avantages: ['Tout de la formule 1 An', 'Support technique prioritaire', 'Mises à jour applicatives incluses']
  },
  {
    id: '5ans', label: '5 Ans VIP', tagline: 'VIP Premium', duree_mois: 60, prix: 5000,
    chariowProductId: 'prd_s877x4vl',
    chariowCheckoutUrl: 'https://soudoboutik-ebook.mychariow.shop/prd_s877x4vl/checkout',
    premiumFiches: true,
    avantages: ['Tout de la formule 3 Ans', 'Bibliothèque de fiches pédagogiques', 'Support ultra-prioritaire']
  }
];

const SCAN_API_URL = 'https://mastanote-backend-j9hh.onrender.com/api/scan';
const LICENSE_API_URL = 'https://mastanote-backend-j9hh.onrender.com/api/validate-license';
const ASSISTANT_API_URL = 'https://mastanote-backend-j9hh.onrender.com/api/assistant';
const FICHES_PEDAGOGIQUES_URL = 'https://soudoboutik-ebook.mychariow.shop';
const BOUTIQUE_URL = 'https://xjqdkqwz.mychariow.shop';
const SECONDAIRE_URL = 'https://mastanote-secondaire-ai.onrender.com';

// --- ASSISTANT IA ---
const VALID_TABS = ['dashboard', 'saisie', 'scan', 'eleves', 'enrolement', 'parametres'];

const ASSISTANT_QUICK_REPLIES = {
  dashboard: ["Comment saisir mes notes ?", "Pourquoi EducMaster refuse mon fichier ?", "C'est quoi le mode essai ?"],
  saisie: ["Comment utiliser la saisie vocale ?", "Comment saisir la note totale ?", "Que veut dire 'Perfectionnement' ?"],
  scan: ["Comment scanner un registre complet ?", "À quoi sert la page de garde ?", "Pourquoi mes notes sont-elles ventilées ?"],
  eleves: ["Comment importer ma liste EducMaster ?", "Qu'est-ce que le modèle EducMaster ?", "Un élève manque dans mon modèle, que faire ?"],
  enrolement: ["Comment enrôler un nouvel élève ?", "Le matricule est-il obligatoire ?", "Comment scanner une fiche d'enrôlement ?"],
  parametres: ["Comment activer ma licence ?", "Comment verrouiller mon établissement ?", "Quelles sont les formules d'abonnement ?"]
};

// --- NAVIGATION (barre du bas sur mobile / onglets sur ordinateur) ---
const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tableau de bord', short: 'Tableau', icon: TrendingUp },
  { id: 'saisie', label: 'Saisie Express', short: 'Saisie', icon: Mic },
  { id: 'scan', label: 'Scanner IA', short: 'Scanner', icon: Camera },
  { id: 'eleves', label: 'Liste des Élèves', short: 'Élèves', icon: Users },
  { id: 'enrolement', label: 'Enrôler Vos Élèves', short: 'Enrôler', icon: Plus }
];

const ELEVES_INITIAL_CM2 = [
  { id: '1', matricule: '24-CM2-001', nom: 'ABALO', prenoms: 'Sena Jean' },
  { id: '2', matricule: '24-CM2-002', nom: 'BIO', prenoms: 'N\'gobi Chabi' },
  { id: '3', matricule: '24-CM2-003', nom: 'GNONLONFOUN', prenoms: 'Afiwa Marie' },
  { id: '4', matricule: '24-CM2-004', nom: 'SESSOU', prenoms: 'Koffi Albert' },
  { id: '5', matricule: '24-CM2-005', nom: 'TOSSOU', prenoms: 'Yélian Reine' },
  { id: '6', matricule: '24-CM2-006', nom: 'KODJOH', prenoms: 'Merveille' },
  { id: '7', matricule: '24-CM2-007', nom: 'IDOHOU', prenoms: 'Babajide Paul' },
  { id: '8', matricule: '24-CM2-008', nom: 'ADANZAN', prenoms: 'Sèmèvo Pierre' }
];

const STORAGE_KEY = 'mastanote-ai-state-v2';

// ==========================================================
// UTILITAIRES (hors composant)
// ==========================================================

// Clé de stockage propre à chaque compte : les données d'un compte ne se mélangent plus à celles d'un autre sur le même appareil.
const storageKeyFor = (uid) => (uid ? `${STORAGE_KEY}:${uid}` : STORAGE_KEY);

const loadPersistedState = (uid) => {
  try {
    const key = storageKeyFor(uid);
    let raw = localStorage.getItem(key);
    // Première connexion de ce compte après la mise à jour : il reprend les données déjà présentes sur l'appareil.
    // La copie d'origine n'est jamais supprimée : aucune perte possible.
    if (raw === null && uid) {
      const legacy = localStorage.getItem(STORAGE_KEY);
      // Les données d'avant la mise à jour ne sont reprises que par le PREMIER compte qui se connecte sur cet appareil.
      const cleProprietaire = `${STORAGE_KEY}:proprietaire-initial`;
      const proprietaire = localStorage.getItem(cleProprietaire);
      if (legacy !== null && (proprietaire === null || proprietaire === uid)) {
        localStorage.setItem(key, legacy);
        localStorage.setItem(cleProprietaire, uid);
        raw = legacy;
      }
    }
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.error("Impossible de lire les données sauvegardées :", err);
    return null;
  }
};

const slugifyForFilename = (str) =>
  (str || '')
    .toString()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase();

const normalizeName = (s) =>
  (s || '').toString().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const round2 = (v) => Math.round(v * 100) / 100;

const toNum = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// Ventile une note TOTALE (composition + performance) en { note, perf } avec perf ≤ PERF_MAX.
// La somme note + perf est toujours égale au total saisi.
const ventilateTotal = (total, strategy = 'proportionnelle') => {
  const t = clamp(round2(total), 0, 20);
  let perf;
  if (strategy === 'max') perf = Math.min(PERF_MAX, t);
  else if (strategy === 'zero') perf = 0;
  else perf = Math.round(((t / 20) * PERF_MAX) * 4) / 4; // proportionnelle, au quart de point
  // Règle des 10/20 : aucun perfectionnement sous le seuil, et la note obtenue ne redescend jamais sous 10
  // quand il y a du perfectionnement (le perfectionnement est donc plafonné à total - 10).
  perf = Math.max(0, Math.min(perf, PERF_MAX, t - PERF_MIN_NOTE));
  return { note: round2(t - perf), perf };
};

// Extrait un tableau d'une réponse JSON potentiellement enveloppée dans un objet.
const extractArray = (o) => {
  if (Array.isArray(o)) return o;
  if (o && typeof o === 'object') {
    const found = Object.values(o).find(v => Array.isArray(v));
    if (found) return found;
  }
  throw new Error("Réponse de l'IA illisible.");
};

// Parse un tableau JSON, même tronqué : récupère tous les objets complets.
const parseJsonArrayLenient = (rawText) => {
  const clean = (rawText || '').replace(/```json|```/gi, '').trim();
  const start = clean.indexOf('[');
  if (start === -1) {
    try { return extractArray(JSON.parse(clean)); } catch (e) { throw new Error("Réponse de l'IA illisible."); }
  }
  const body = clean.slice(start);
  try { return extractArray(JSON.parse(body)); } catch (e) { /* tronquée ou texte parasite */ }

  let depth = 0, inStr = false, esc = false, lastComplete = -1;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 1 && c === '}') lastComplete = i;
    }
  }
  if (lastComplete === -1) throw new Error("Réponse de l'IA illisible.");
  return JSON.parse(body.slice(0, lastComplete + 1) + ']');
};

// Redimensionne + compresse une image (JPEG) pour accélérer l'envoi et l'analyse.
const fileToCompressedImage = (file, maxSide = 1800, quality = 0.85) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(url);
        resolve({ base64: dataUrl.split(',')[1], mediaType: 'image/jpeg', previewUrl: dataUrl });
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Format d'image non supporté (essayez JPG ou PNG)."));
    };
    img.src = url;
  });

// Limite le nombre de tâches simultanées : les suivantes attendent qu'une place se libère.
const createGate = (max) => {
  let active = 0;
  const waiting = [];
  return {
    enter: () => new Promise(resolve => {
      if (active < max) {
        active++;
        resolve();
      } else {
        waiting.push(resolve);
      }
    }),
    leave: () => {
      const next = waiting.shift();
      if (next) next(); // la place est transmise à la tâche suivante
      else active--;
    }
  };
};

// Appel du backend. Le serveur gère lui-même les surcharges (503) et les quotas (429) de Google ;
// ici, on ne relance que les coupures réseau, les délais dépassés et les erreurs serveur sans code.
const callScanApi = async (file, promptText) => {
  const MAX_ATTEMPTS = 3;
  let lastErr = new Error('Échec');
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await fetch(SCAN_API_URL, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ imageBase64: file.base64, mediaType: file.mediaType, promptText }),
        signal: controller.signal
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const err = new Error(errData.error || `Erreur serveur : ${response.status}`);
        err.code = errData.code || null; // 'QUOTA' ou 'OVERLOADED' : jamais relancé ici
        err.retryable = !errData.code && response.status >= 500;
        throw err;
      }
      const data = await response.json();
      return typeof data.content === 'string' ? data.content : '';
    } catch (err) {
      lastErr = err;
      const retryable = err.name === 'AbortError' || err.retryable || err instanceof TypeError;
      if (!retryable || attempt === MAX_ATTEMPTS) break;
      await new Promise(r => setTimeout(r, 2000 * attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  if (lastErr.name === 'AbortError') throw new Error("Délai dépassé : le serveur n'a pas répondu.");
  throw lastErr;
};

// ---------------------------------------------------------
// SCAN DE REGISTRE : prompt + rapprochement Numéro ➔ Élève
// ---------------------------------------------------------

// Prompt unique pour toutes les pages : la page de garde (Numéro ➔ Nom) et les pages de notes
// (Numéro ➔ Matière ➔ Note). L'IA ne fait QUE lire ; la jonction par numéro est faite par l'application.
const buildRegistrePrompt = ({ role, mode, targetMatieres, evaluationLabel }) => {
  const listeMatieres = targetMatieres.map(m => `- "${m.id}" = ${m.exportLabel}`).join('\n');
  const consigneRole = role === 'referentiel'
    ? 'Cette image est la PAGE DE GARDE (liste des élèves) : ne renvoie QUE des objets de type "r".'
    : role === 'notes'
      ? 'Cette image est une PAGE DE NOTES : ne renvoie QUE des objets de type "n".'
      : "Détermine toi-même ce que contient l'image : une page peut contenir la liste des élèves, des notes, ou les deux.";
  const consigneMatieres = mode === 'all'
    ? "Détecte AUTOMATIQUEMENT les matières présentes à partir des en-têtes de colonnes et ne renvoie que celles que tu vois. Les intitulés du registre peuvent différer légèrement (abréviations, ordre différent) : associe chacun à l'identifiant le plus proche."
    : `Ne renvoie QUE la matière "${targetMatieres[0].id}" (${targetMatieres[0].exportLabel}).`;

  return `Tu analyses la photo d'une page d'un registre d'appel et de notes d'une classe de primaire au Bénin (évaluation : "${evaluationLabel}").

Une page peut contenir :
(A) la PAGE DE GARDE : une table Numéro d'ordre -> Nom et Prénom(s) de chaque élève ;
(B) une PAGE DE NOTES : des numéros d'ordre (sans noms) avec, pour chaque matière, une ou plusieurs colonnes de notes.
${consigneRole}

Matières possibles (identifiant = libellé) :
${listeMatieres}

${consigneMatieres}

Réponds UNIQUEMENT avec un tableau JSON compact (une seule ligne, sans markdown) contenant deux sortes d'objets :
- pour chaque ligne de la liste des élèves : {"t":"r","n":<numéro>,"nom":"<Nom Prénom(s) tels qu'écrits>"}
- pour chaque note lue : {"t":"n","m":"<identifiant de matière>","n":<numéro>,"note":<valeur>,"perf":<valeur>,"total":<valeur>}

Règles pour les notes :
- "n" est le numéro d'ordre de la ligne (nombre entier), tel qu'écrit dans la colonne des numéros.
- "note" = note de composition de l'élève ; "perf" = note de performance (au maximum ${PERF_MAX}, et seulement si la composition atteint ${PERF_MIN_NOTE}/20) ; "total" = note globale (composition + performance).
- Ne remplis QUE ce qui est réellement écrit. Si une seule valeur existe pour une matière, mets-la dans "total". Omets les champs absents ou illisibles.
- La matière se déduit de l'en-tête de la colonne. Si aucun identifiant ne correspond, mets "m":null et recopie l'en-tête lu dans "l".
- N'invente rien. Si rien n'est lisible, réponds [].

Exemple : [{"t":"r","n":1,"nom":"ABALO Sena Jean"},{"t":"n","m":"dictee","n":1,"total":15},{"t":"n","m":"maths","n":1,"note":13,"perf":2}]`;
};

// Distance d'édition (tolère une faute de lecture de l'OCR dans un nom)
const levenshtein = (a, b) => {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[n];
};

const nameTokens = (s) => normalizeName(s).split(' ').filter(Boolean);

const tokensMatch = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && levenshtein(a, b) <= 1);

// Combien de mots du nom le plus court se retrouvent dans le nom le plus long
const nameOverlap = (tokensA, tokensB) => {
  const [short, long] = tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
  const used = new Set();
  let hits = 0;
  short.forEach(t => {
    const idx = long.findIndex((u, i) => !used.has(i) && tokensMatch(t, u));
    if (idx !== -1) { used.add(idx); hits++; }
  });
  return { hits, shortLen: short.length, longLen: long.length };
};

// Retrouve l'élève de la classe correspondant à un nom lu sur la page de garde.
// Retourne null si le nom est absent de la classe ou ambigu (jamais de rapprochement au hasard).
const matchNameToStudent = (rawName, students, usedIds) => {
  const tokens = nameTokens(rawName);
  if (tokens.length === 0) return null;
  const candidates = [];
  students.forEach(el => {
    if (usedIds.has(el.id)) return;
    const ov = nameOverlap(tokens, nameTokens(`${el.nom} ${el.prenoms}`));
    if (ov.shortLen > 0 && ov.hits === ov.shortLen) {
      candidates.push({ el, hits: ov.hits, exact: ov.shortLen === ov.longLen });
    }
  });
  if (candidates.length === 0) return null;
  const exact = candidates.filter(c => c.exact);
  if (exact.length === 1) return exact[0].el;
  const pool = exact.length > 1 ? exact : candidates;
  const best = Math.max(...pool.map(c => c.hits));
  const top = pool.filter(c => c.hits === best);
  return top.length === 1 ? top[0].el : null;
};

// Secours : retrouve une matière à partir d'un en-tête lu (si l'IA n'a pas donné d'identifiant valide).
const matchMatiereFromLabel = (label) => {
  const t = normalizeName(label);
  if (!t) return null;
  const words = t.split(' ');
  if (t.includes('dictee')) return 'dictee';
  if (words.includes('math') || words.includes('maths') || t.includes('mathematiques')) return 'maths';
  if (t.includes('expression ecrite') || t.includes('exp ecrite')) return 'expression_ecrite';
  if (t.includes('comprehension')) return 'comprehension';
  if (t.includes('oral')) return 'ea_oral';
  if (t.includes('dessin') || t.includes('couture')) return 'ea_dessin';
  if (words.includes('eps') || t.includes('phys') || t.includes('sportive')) return 'eps';
  if (words.includes('est') || t.includes('scien')) return 'est';
  if (words.includes('es') || t.includes('sociale')) return 'es';
  return null;
};

// Résumé court de ce qu'une image contient (affiché sur la vignette)
const describeScanPage = (items) => {
  const nbRef = items.filter(it => it.t === 'r').length;
  const notes = items.filter(it => it.t === 'n');
  const nbMat = new Set(notes.map(it => it.m || it.l || '?')).size;
  if (nbRef > 0 && notes.length > 0) return `Noms ${nbRef} + notes ${notes.length}`;
  if (nbRef > 0) return `Page de garde · ${nbRef} noms`;
  if (notes.length > 0) return `Notes · ${nbMat} mat. · ${notes.length}`;
  return 'Rien de lisible';
};

// --- ASSISTANT : liens cliquables, uniquement vers des domaines de confiance ---
const SAFE_LINK_HOSTS = [
  'educmaster.bj',
  'ticmaster.com',
  'mychariow.shop',
  'mastanote-ai.onrender.com',
  'mastanote-secondaire-ai.onrender.com'
];

const isSafeLink = (url) => {
  try {
    const host = new URL(url).hostname;
    return SAFE_LINK_HOSTS.some(d => host === d || host.endsWith('.' + d));
  } catch (e) {
    return false;
  }
};

const renderTextWithLinks = (text) => {
  const parts = text.split(/(https?:\/\/[^\s)]*[^\s).,;:!?])/g);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) && isSafeLink(part)
      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline text-indigo-300 break-all">{part}</a>
      : <React.Fragment key={i}>{part}</React.Fragment>
  );
};

// ==========================================================
// COMPOSANT PRINCIPAL
// ==========================================================
// La page d'accueil est publique ; le tableau de bord n'est accessible qu'après inscription / connexion
// (voir AuthGate.tsx). L'application est remontée à chaque connexion ou déconnexion.
export default function App() {
  return (
    <AuthProvider>
      <MastaNoteApp />
    </AuthProvider>
  );
}

function MastaNoteApp() {
  const { authUser, signOutUser } = useAuth();
  // Connecté : tableau de bord directement. Visiteur : page d'accueil.
  const [hasEnteredApp, setHasEnteredAppRaw] = useState(Boolean(authUser));
  // Écran d'identification ouvert depuis l'accueil : 'login' | 'signup' | null
  const [authView, setAuthView] = useState(null);
  // Entrer dans l'application sans être connecté ouvre l'inscription (tous les boutons de l'accueil passent ici)
  const setHasEnteredApp = (value) => {
    if (value && !authUser) {
      setAuthView('signup');
      return;
    }
    setHasEnteredAppRaw(value);
  };
  const [persisted] = useState(() => loadPersistedState(authUser?.uid));

  const [user, setUser] = useState(persisted?.user || {
    nom: 'Enseignant Bénin',
    tel: '0197000000',
    statut_abonnement: 'demo',
    planId: null,
    plan: null,
    expireLe: null,
    etablissement: '',
    etablissementVerrouille: false,
    exportUsed: false
  });

  const [classes, setClasses] = useState(persisted?.classes || [
    { id: 'class-1', nom: 'CM2 Émeraude', niveau: 'CM2', eleves: ELEVES_INITIAL_CM2 }
  ]);

  // Structure : notes[classeId][evaluationId][matiereId][eleveId] = { note, perf }
  const [notes, setNotes] = useState(persisted?.notes || {
    'class-1': {
      'sommative1': {
        'maths': {
          '1': { note: 13, perf: 1.5 }, '2': { note: 7.5, perf: 0 }, '3': { note: 14, perf: 2 },
          '4': { note: 9, perf: 0 }, '5': { note: 16, perf: 2 }
        },
        'dictee': {
          '1': { note: 11, perf: 1 }, '2': { note: 8, perf: 0 }, '3': { note: 13.5, perf: 1.5 }
        }
      }
    }
  });

  const [ventilationStrategy, setVentilationStrategy] = useState(persisted?.ventilationStrategy || 'proportionnelle');

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(storageKeyFor(authUser?.uid), JSON.stringify({ user, classes, notes, ventilationStrategy }));
      } catch (err) {
        console.error("Impossible de sauvegarder les données :", err);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [user, classes, notes, ventilationStrategy, authUser?.uid]);

  // --- STABILISATION MOBILE : bloque le pinch-to-zoom iOS (gesturestart) ---
  useEffect(() => {
    const prevent = (e) => e.preventDefault();
    document.addEventListener('gesturestart', prevent);
    document.addEventListener('gesturechange', prevent);
    document.addEventListener('gestureend', prevent);
    return () => {
      document.removeEventListener('gesturestart', prevent);
      document.removeEventListener('gesturechange', prevent);
      document.removeEventListener('gestureend', prevent);
    };
  }, []);

  const [selectedClassId, setSelectedClassId] = useState('class-1');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [affiliationOpen, setAffiliationOpen] = useState(false);
  const [studioPhotoOpen, setStudioPhotoOpen] = useState(false);
  const [activeMatiere, setActiveMatiere] = useState('maths');
  const [activeEvaluation, setActiveEvaluation] = useState('sommative1');

  const [currentSaisieIndex, setCurrentSaisieIndex] = useState(0);
  const [tempNote, setTempNote] = useState('');
  const [tempPerf, setTempPerf] = useState('');
  const [saisieTotalMode, setSaisieTotalMode] = useState(false);

  const [newClassName, setNewClassName] = useState('');
  const [newClassNiveau, setNewClassNiveau] = useState('CM2');
  const [showAddClassModal, setShowAddClassModal] = useState(false);

  const [newStudentNom, setNewStudentNom] = useState('');
  const [newStudentPrenoms, setNewStudentPrenoms] = useState('');
  const [newStudentMatricule, setNewStudentMatricule] = useState('');

  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('Cliquez sur le micro pour parler');

  const [paywallModal, setPaywallModal] = useState(false);
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [activationStatus, setActivationStatus] = useState('idle');
  const [activationMessage, setActivationMessage] = useState('');
  const [notif, setNotif] = useState(null);
  const [updateInfo, setUpdateInfo] = useState(null);

  // --- INTERFACE : menus, tiroirs, sections repliables ---
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false); // module Rapports d'étape (ouvert par la carte ou le menu)
  const [classMenuOpen, setClassMenuOpen] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const [enrolScanOpen, setEnrolScanOpen] = useState(false);

  // --- ASSISTANT IA ---
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantInput, setAssistantInput] = useState('');
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantImages, setAssistantImages] = useState([]); // captures d'écran en attente d'envoi
  const [assistantImgBusy, setAssistantImgBusy] = useState(false);

  // --- SCANNER IA (registre multi-pages + mode toutes matières) ---
  const [scanMode, setScanMode] = useState('single'); // 'single' | 'all'
  const [scanMatiere, setScanMatiere] = useState('maths');
  const [scanEvaluation, setScanEvaluation] = useState('sommative1');
  const [scanFiles, setScanFiles] = useState([]);
  const [scanStatus, setScanStatus] = useState('idle'); // idle | analyzing | review | error
  const [scanResults, setScanResults] = useState([]);
  const [scanReport, setScanReport] = useState(null);
  const [scanUseRosterOrder, setScanUseRosterOrder] = useState(false);
  const [scanReviewMatiere, setScanReviewMatiere] = useState(null);
  const [scanErrorMsg, setScanErrorMsg] = useState('');
  const [scanProgressMsg, setScanProgressMsg] = useState('');

  // --- ENRÔLEMENT ---
  const [enrolements, setEnrolements] = useState([]);
  const [enrolNom, setEnrolNom] = useState('');
  const [enrolPrenoms, setEnrolPrenoms] = useState('');
  const [enrolSexe, setEnrolSexe] = useState('M');
  const [enrolNationalite, setEnrolNationalite] = useState('Béninoise');
  const [enrolDateNaissance, setEnrolDateNaissance] = useState('');
  const [enrolLieuNaissance, setEnrolLieuNaissance] = useState('');
  const [enrolTelephone, setEnrolTelephone] = useState('');
  const [enrolIsListening, setEnrolIsListening] = useState(false);
  const [enrolVoiceField, setEnrolVoiceField] = useState(null);
  const [enrolVoiceStatus, setEnrolVoiceStatus] = useState('');

  const [enrolScanImage, setEnrolScanImage] = useState(null);
  const [enrolScanStatus, setEnrolScanStatus] = useState('idle');
  const [enrolScanResults, setEnrolScanResults] = useState([]);
  const [enrolScanErrorMsg, setEnrolScanErrorMsg] = useState('');
  const [enrolScanProgressMsg, setEnrolScanProgressMsg] = useState('');

  const recognitionRef = useRef(null);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const importFileInputRef = useRef(null);
  const enrolCameraInputRef = useRef(null);
  const enrolGalleryInputRef = useRef(null);
  const assistantScrollRef = useRef(null);
  const assistantFileInputRef = useRef(null);
  const assistantImagesRef = useRef([]);
  assistantImagesRef.current = assistantImages;

  const isPremiumPlan = user.statut_abonnement === 'actif' && user.planId === '5ans';
  const isTrial = user.statut_abonnement === 'demo';
  const canExport = !isTrial || !user.exportUsed;

  const truncateStudentsList = (list, max = TRIAL_CLASS_MAX_ELEVES) => {
    if (!isTrial || list.length <= max) return { list, truncated: false };
    return { list: list.slice(0, max), truncated: true };
  };

  const triggerNotif = (message, type = 'success') => {
    setNotif({ message, type });
    setTimeout(() => setNotif(null), 4000);
  };

  useEffect(() => {
    const handleUpdateAvailable = (e) => {
      setUpdateInfo({ activateUpdate: e.detail.activateUpdate });
    };
    const memorisee = (window as any).__mastanoteMiseAJour;
    if (memorisee) setUpdateInfo({ activateUpdate: memorisee.activateUpdate });
    window.addEventListener('mastanote-update-available', handleUpdateAvailable);
    return () => window.removeEventListener('mastanote-update-available', handleUpdateAvailable);
  }, []);

  // --- PARCOURS GUIDÉS : visibles seulement si VITE_PARCOURS est activé (voir src/parcours/) ---
  const parcoursGuides = useParcours({
    classes,
    selectedClassId,
    trialClassId: TRIAL_CLASS_ID,
    abonnement: user.statut_abonnement,
    scanStatus,
    notes,
    cleStockage: storageKeyFor(authUser?.uid) + ':parcours'
  });
  const agirParcoursGuides = (etape) => {
    const cible = etape && etape.cible;
    if (!cible) return;
    const visee = parcoursGuides.classeVisee;
    const changementDeClasse = Boolean(visee && !visee.selectionnee);
    if (changementDeClasse) {
      setSelectedClassId(visee.id);
      setCurrentSaisieIndex(0);
    }
    parcoursGuides.noterEtape(etape.id);
    if (cible.action === 'creer-classe') {
      goToTab('eleves');
      setShowAddClassModal(true);
      return;
    }
    if (cible.action === 'importer-liste') {
      goToTab('eleves');
      triggerNotif("Dans « Élèves », choisissez le fichier EducMaster à importer.", 'success');
      return;
    }
    if (cible.action === 'exporter-educmaster') {
      if (changementDeClasse) {
        triggerNotif("Classe « " + visee.nom + " » sélectionnée. Touchez de nouveau « Exporter ».", 'success');
        return;
      }
      exportToEducMaster();
      return;
    }
    if (cible.onglet) {
      if (changementDeClasse) {
        setActiveTab(cible.onglet);
        setMenuOpen(false);
      } else {
        goToTab(cible.onglet);
      }
    }
  };

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return undefined;

    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.lang = 'fr-FR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setIsListening(true);
      setVoiceStatus(saisieTotalMode
        ? "Écoute active... Dites par exemple : 'Quinze'"
        : "Écoute active... Dites par exemple : 'Treize et deux'");
    };
    rec.onresult = (event) => {
      const text = event.results[0][0].transcript;
      processVoiceCommand(text);
    };
    rec.onerror = () => {
      setVoiceStatus("Une erreur est survenue lors de l'écoute.");
      setIsListening(false);
    };
    rec.onend = () => setIsListening(false);

    recognitionRef.current = rec;

    return () => {
      rec.onstart = null; rec.onresult = null; rec.onerror = null; rec.onend = null;
      try { rec.stop(); } catch (e) { /* déjà arrêté */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClassId, activeMatiere, activeEvaluation, currentSaisieIndex, saisieTotalMode]);

  const processVoiceCommand = (text) => {
    setVoiceStatus(`Reconnu : "${text}"`);
    const matches = text.toLowerCase().trim().match(/([0-9]+[.,]?[0-9]*)/g);
    if (!matches) {
      setVoiceStatus("Je n'ai pas compris de chiffres. Réessayez.");
      return;
    }
    const first = parseFloat(matches[0].replace(',', '.'));
    if (!(first >= 0 && first <= 20)) {
      setVoiceStatus("Désolé, les notes doivent être comprises entre 0 et 20.");
      return;
    }
    setTempNote(first.toString());

    if (saisieTotalMode) {
      triggerNotif(`Note totale détectée : ${first}/20 (ventilation automatique)`, 'success');
      return;
    }
    if (first < PERF_MIN_NOTE) {
      setTempPerf('0');
      triggerNotif(`Note détectée : ${first}/20 (pas de perfectionnement sous ${PERF_MIN_NOTE}/20)`, 'success');
      return;
    }
    if (matches[1]) {
      const second = parseFloat(matches[1].replace(',', '.'));
      if (second >= 0 && second <= PERF_MAX) {
        setTempPerf(second.toString());
        triggerNotif(`Notes détectées : Note ${first}/20, Perf ${second}/${PERF_MAX}`, 'success');
      } else {
        triggerNotif(`Note détectée : ${first}/20 (perfectionnement non reconnu : maximum ${PERF_MAX})`, 'error');
      }
    } else {
      triggerNotif(`Note détectée : ${first}/20`, 'success');
    }
  };

  const toggleListening = () => {
    if (!recognitionRef.current) {
      triggerNotif("La reconnaissance vocale n'est pas supportée sur ce navigateur.", 'error');
      return;
    }
    if (isListening) recognitionRef.current.stop();
    else recognitionRef.current.start();
  };

  const activeClass = classes.find(c => c.id === selectedClassId) || classes[0];
  const activeEleve = activeClass?.eleves[currentSaisieIndex];

  // Navigation avec garde : saisie et scanner nécessitent au moins un élève.
  const goToTab = (tabId) => {
    if ((tabId === 'saisie' || tabId === 'scan') && !(activeClass?.eleves.length > 0)) {
      triggerNotif("Veuillez d'abord ajouter des élèves à votre classe.", 'error');
      setActiveTab('eleves');
      setMenuOpen(false);
      return;
    }
    setActiveTab(tabId);
    setMenuOpen(false);
  };

  useEffect(() => {
    if (activeClass && activeEleve) {
      const cur = notes[selectedClassId]?.[activeEvaluation]?.[activeMatiere]?.[activeEleve.id] || {};
      if (saisieTotalMode && cur.note !== undefined) {
        setTempNote(String(round2(cur.note + (cur.perf ?? 0))));
      } else {
        setTempNote(cur.note !== undefined ? cur.note.toString() : '');
      }
      setTempPerf(cur.perf !== undefined ? cur.perf.toString() : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSaisieIndex, activeMatiere, activeEvaluation, selectedClassId, saisieTotalMode]);

  const handleSaveCurrentAndNext = () => {
    if (!activeClass || !activeEleve) return;

    let finalNote;
    let finalPerf;
    const n = parseFloat(tempNote);
    const p = parseFloat(tempPerf);

    if (tempNote !== '') {
      if (isNaN(n) || n < 0 || n > 20) {
        triggerNotif("La note doit être comprise entre 0 et 20.", 'error');
        return;
      }
      if (saisieTotalMode) {
        const split = ventilateTotal(n, ventilationStrategy);
        finalNote = split.note;
        finalPerf = split.perf;
      } else {
        finalNote = n;
        if (n < PERF_MIN_NOTE) finalPerf = 0; // règle : aucun perfectionnement sous 10/20
        if (tempPerf !== '') {
          if (isNaN(p) || p < 0 || p > PERF_MAX) {
            triggerNotif(`La note de perfectionnement doit être comprise entre 0 et ${PERF_MAX}.`, 'error');
            return;
          }
          finalPerf = n < PERF_MIN_NOTE ? 0 : p;
        }
      }
    } else if (!saisieTotalMode && tempPerf !== '') {
      if (isNaN(p) || p < 0 || p > PERF_MAX) {
        triggerNotif(`La note de perfectionnement doit être comprise entre 0 et ${PERF_MAX}.`, 'error');
        return;
      }
      finalPerf = p;
    }

    setNotes(prev => {
      const classData = prev[selectedClassId] || {};
      const evalData = classData[activeEvaluation] || {};
      const matiereData = evalData[activeMatiere] || {};
      return {
        ...prev,
        [selectedClassId]: {
          ...classData,
          [activeEvaluation]: {
            ...evalData,
            [activeMatiere]: {
              ...matiereData,
              [activeEleve.id]: { note: finalNote, perf: finalPerf }
            }
          }
        }
      };
    });

    if (finalNote !== undefined) parcoursGuides.evenement('note-enregistree', selectedClassId);
    if (currentSaisieIndex < activeClass.eleves.length - 1) {
      setCurrentSaisieIndex(prev => prev + 1);
    } else {
      triggerNotif("Saisie terminée pour cette classe !", 'success');
    }
  };

  const handlePrev = () => {
    if (currentSaisieIndex > 0) setCurrentSaisieIndex(prev => prev - 1);
  };

  // --- QUOTA DE CLASSES OFFICIELLES (la classe d'essai est hors quota) ---
  const getMaxCreatableClasses = () => {
    if (user.statut_abonnement !== 'actif') return 0;
    if (user.planId === '5ans') return 6;
    return 2;
  };

  const handleCreateClass = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newClassName.trim()) return;

    const officialClassesCount = classes.filter(c => c.id !== TRIAL_CLASS_ID).length;
    const maxCreatable = getMaxCreatableClasses();
    if (officialClassesCount >= maxCreatable) {
      const totalDisponible = maxCreatable + 1;
      triggerNotif(`Votre formule actuelle autorise au maximum ${totalDisponible} classe(s) au total (dont la classe d'essai "CM2 Émeraude"). Passez à une formule supérieure pour en créer davantage.`, 'error');
      setShowAddClassModal(false);
      setPaywallModal(true);
      return;
    }

    const newClass = { id: `class-${Date.now()}`, nom: newClassName, niveau: newClassNiveau, eleves: [] };

    setClasses(prev => [...prev, newClass]);
    setSelectedClassId(newClass.id);
    setCurrentSaisieIndex(0);
    setNewClassName('');
    setShowAddClassModal(false);
    triggerNotif(`Classe "${newClass.nom}" créée avec succès !`);
  };

  const handleDeleteClass = () => {
    setClassMenuOpen(false);
    if (classes.length <= 1) {
      triggerNotif("Vous devez conserver au moins une classe.", 'error');
      return;
    }
    if (!activeClass) return;
    if (!confirm(`Voulez-vous vraiment supprimer la classe "${activeClass.nom}" et toutes ses notes ? Cette action est irréversible.`)) return;

    const remaining = classes.filter(c => c.id !== activeClass.id);
    setClasses(remaining);
    setNotes(prev => {
      const updated = { ...prev };
      delete updated[activeClass.id];
      return updated;
    });
    setSelectedClassId(remaining[0].id);
    setCurrentSaisieIndex(0);
    triggerNotif(`Classe "${activeClass.nom}" supprimée.`);
  };

  const generateUniqueMatricule = () => {
    const existing = new Set(activeClass.eleves.map(el => el.matricule));
    let candidate;
    let attempts = 0;
    do {
      candidate = `24-${activeClass.niveau}-${Math.floor(100 + Math.random() * 900)}`;
      attempts++;
    } while (existing.has(candidate) && attempts < 50);
    return candidate;
  };

  const handleAddStudent = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newStudentNom.trim() || !newStudentPrenoms.trim()) {
      triggerNotif("Veuillez remplir le nom et le prénom de l'élève.", 'error');
      return;
    }

    if (isTrial && activeClass.eleves.length >= TRIAL_CLASS_MAX_ELEVES) {
      triggerNotif(`Mode essai : la classe "CM2 Émeraude" est limitée à ${TRIAL_CLASS_MAX_ELEVES} élèves. Abonnez-vous pour créer vos propres classes sans cette limite.`, 'error');
      setPaywallModal(true);
      return;
    }

    const matriculeGenere = newStudentMatricule.trim() || generateUniqueMatricule();
    const newStudent = {
      id: `student-${Date.now()}`, matricule: matriculeGenere,
      nom: newStudentNom.toUpperCase(), prenoms: newStudentPrenoms
    };

    setClasses(prev => prev.map(c => c.id === selectedClassId ? { ...c, eleves: [...c.eleves, newStudent] } : c));

    setNewStudentNom('');
    setNewStudentPrenoms('');
    setNewStudentMatricule('');
    triggerNotif(`${newStudent.nom} ajouté à la classe !`);
  };

  const handleDeleteStudent = (studentId) => {
    setClasses(prev => prev.map(c => c.id === selectedClassId
      ? { ...c, eleves: c.eleves.filter(e => e.id !== studentId) }
      : c
    ));
    triggerNotif("Élève retiré de la classe.");
  };

  // --- IMPORT DE LA LISTE D'ÉLÈVES (canevas EducMaster) ---
  const normalizeHeader = (s) => (s ?? '').toString().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  const detectColumns = (headerRow) => {
    const normalized = (headerRow || []).map(normalizeHeader);
    const idxPrenom = normalized.findIndex(h => h.includes('prenom'));
    const idxMatricule = normalized.findIndex(h => h.includes('matricule'));
    const idxNom = normalized.findIndex((h, i) =>
      i !== idxPrenom && (h === 'nom' || h.startsWith('nom ') || h.includes('nom de famille') || h === 'noms')
    );
    const detectionComplete = idxMatricule !== -1 && idxNom !== -1 && idxPrenom !== -1;
    return detectionComplete
      ? { matricule: idxMatricule, nom: idxNom, prenoms: idxPrenom }
      : { matricule: 0, nom: 1, prenoms: 2 };
  };

  const rowsFromCsvText = (rawText) => {
    const lines = rawText.split(/\r\n|\n|\r/).filter(l => l.trim() !== '');
    if (lines.length < 2) return [];
    const headerLine = lines[0];
    const counts = {
      ',': (headerLine.match(/,/g) || []).length,
      ';': (headerLine.match(/;/g) || []).length,
      '\t': (headerLine.match(/\t/g) || []).length
    };
    const separator = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    const cleanCell = (cell) => cell.trim().replace(/^"+|"+$/g, '').trim();
    return lines.map(line => line.split(separator).map(cleanCell));
  };

  const rowsFromWorkbook = (arrayBuffer) => {
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    let chosenSheetName = workbook.SheetNames[0];
    for (const sheetName of workbook.SheetNames) {
      const preview = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: false, defval: '' });
      const headerRow = preview[0] || [];
      if (headerRow.some(h => normalizeHeader(h).includes('matricule'))) {
        chosenSheetName = sheetName;
        break;
      }
    }
    const sheet = workbook.Sheets[chosenSheetName];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
  };

  const studentsFromRows = (rows) => {
    if (!rows || rows.length < 2) return [];
    const cols = detectColumns(rows[0]);
    const students = [];
    rows.slice(1).forEach((row) => {
      if (!row || row.length === 0) return;
      const matricule = (row[cols.matricule] ?? '').toString().replace(/^'/, '').trim();
      const nom = (row[cols.nom] ?? '').toString().trim();
      const prenoms = (row[cols.prenoms] ?? '').toString().trim();
      if (!matricule || !nom) return;
      students.push({
        id: `import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        matricule, nom: nom.toUpperCase(), prenoms
      });
    });
    return students;
  };

  const applyImportedStudents = (imported) => {
    if (imported.length === 0) {
      triggerNotif("Aucun élève valide trouvé dans ce fichier. Vérifiez qu'il s'agit bien du canevas EducMaster (Matricule, Nom, Prénom).", 'error');
      return;
    }

    let finalStudents = imported;
    let replaced = true;

    if (activeClass && activeClass.eleves.length > 0) {
      replaced = confirm(
        `Cette classe contient déjà ${activeClass.eleves.length} élève(s).\n\nOK = REMPLACER la liste par les ${imported.length} élève(s) importé(s).\nAnnuler = AJOUTER les nouveaux élèves à la liste existante.`
      );
      if (!replaced) {
        const existingMatricules = new Set(activeClass.eleves.map(el => el.matricule));
        const toAdd = imported.filter(s => !existingMatricules.has(s.matricule));
        finalStudents = [...activeClass.eleves, ...toAdd];
      }
    }

    const { list: truncatedStudents, truncated } = truncateStudentsList(finalStudents);
    finalStudents = truncatedStudents;

    setClasses(prev => prev.map(c => c.id === selectedClassId ? { ...c, eleves: finalStudents } : c));

    if (replaced) {
      setNotes(prev => ({ ...prev, [selectedClassId]: {} }));
      setCurrentSaisieIndex(0);
    }

    if (truncated) {
      triggerNotif("Mode essai : Seuls les 5 premiers élèves ont été conservés.", 'error');
      setPaywallModal(true);
    } else {
      triggerNotif(`${imported.length} élève(s) importé(s) avec succès depuis le fichier EducMaster !`, 'success');
    }
  };

  const handleImportEducMasterFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isExcel = /\.(xlsx|xls)$/i.test(file.name);
    const isCsvTxt = /\.(csv|txt)$/i.test(file.name);

    if (!isExcel && !isCsvTxt) {
      triggerNotif("Format non supporté. Veuillez importer un fichier .csv, .txt, .xlsx ou .xls EducMaster.", 'error');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => triggerNotif("Impossible de lire ce fichier.", 'error');

    if (isExcel) {
      reader.onload = () => {
        try {
          const rows = rowsFromWorkbook(reader.result);
          applyImportedStudents(studentsFromRows(rows));
        } catch (err) {
          console.error(err);
          triggerNotif("Erreur lors de la lecture du fichier Excel. Vérifiez qu'il s'agit bien d'un export EducMaster valide.", 'error');
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      reader.onload = () => {
        try {
          const text = typeof reader.result === 'string' ? reader.result : '';
          applyImportedStudents(studentsFromRows(rowsFromCsvText(text)));
        } catch (err) {
          console.error(err);
          triggerNotif("Erreur lors de la lecture du fichier. Vérifiez qu'il s'agit bien d'un export EducMaster valide.", 'error');
        }
      };
      reader.readAsText(file, 'UTF-8');
    }
  };

  // --- STATISTIQUES ---
  const getClassStats = () => {
    if (!activeClass || activeClass.eleves.length === 0) return { moyenne: 0, taux: 0, top: '-', flop: '-', saisis: 0, totalEleves: 0 };
    const matNotes = notes[selectedClassId]?.[activeEvaluation]?.[activeMatiere] || {};
    let total = 0, count = 0, admis = 0, maxNote = -1, minNote = 21, topStudent = '-', flopStudent = '-';

    activeClass.eleves.forEach(el => {
      const studentNoteData = matNotes[el.id];
      if (studentNoteData && studentNoteData.note !== undefined) {
        const n = studentNoteData.note;
        total += n; count++;
        if (n >= 10) admis++;
        if (n > maxNote) { maxNote = n; topStudent = `${el.nom} ${el.prenoms}`; }
        if (n < minNote) { minNote = n; flopStudent = `${el.nom} ${el.prenoms}`; }
      }
    });

    return {
      moyenne: count > 0 ? (total / count).toFixed(2) : '0.00',
      taux: count > 0 ? Math.round((admis / count) * 100) : 0,
      top: maxNote !== -1 ? `${topStudent} (${maxNote}/20)` : '-',
      flop: minNote !== 21 ? `${flopStudent} (${minNote}/20)` : '-',
      saisis: count, totalEleves: activeClass.eleves.length
    };
  };

  const stats = getClassStats();

  // --- EXPORT EDUCMASTER (.xlsx) ---
  // Compte les cases qui ont une note mais pas de perfectionnement.
  const countLoneNotes = () => {
    let count = 0;
    activeClass.eleves.forEach(el => {
      MATIERES_PRIMAIRE.forEach(m => {
        const d = notes[selectedClassId]?.[activeEvaluation]?.[m.id]?.[el.id];
        if (d && d.note !== undefined && d.perf === undefined && d.note >= PERF_MIN_NOTE) count++;
      });
    });
    return count;
  };

  const exportToEducMaster = () => {
    if (isTrial && !canExport) {
      triggerNotif("Vous avez déjà utilisé votre export d'essai gratuit (1/1). Abonnez-vous pour exporter sans limite.", 'error');
      setPaywallModal(true);
      return;
    }
    if (!activeClass || activeClass.eleves.length === 0) {
      triggerNotif("Aucun élève dans cette classe à exporter.", 'error');
      return;
    }

    // Notes seules (sans perfectionnement) : proposer de les traiter comme notes TOTALES.
    const lone = countLoneNotes();
    const ventilateLone = lone > 0 && confirm(
      `${lone} case(s) contiennent une note d'au moins ${PERF_MIN_NOTE}/20 sans note de perfectionnement.\n\nOK = les considérer comme des notes TOTALES et les ventiler automatiquement (note + perfectionnement ≤ ${PERF_MAX}) dans le fichier exporté.\nAnnuler = exporter telles quelles (perfectionnement vide).\n\n(Vos données enregistrées ne sont pas modifiées.)`
    );

    const row1 = ['Matricule', 'Nom', 'Prénoms'];
    MATIERES_PRIMAIRE.forEach(m => row1.push(m.exportLabel, ''));

    const row2 = ['', '', ''];
    MATIERES_PRIMAIRE.forEach(() => row2.push(EDUCMASTER_SUBHEADERS.note, EDUCMASTER_SUBHEADERS.perf));

    const rows = [row1, row2];
    let perfCorrected = 0;

    activeClass.eleves.forEach(el => {
      const row = [el.matricule, el.nom, el.prenoms];
      MATIERES_PRIMAIRE.forEach(m => {
        const d = notes[selectedClassId]?.[activeEvaluation]?.[m.id]?.[el.id] || {};
        let noteOut = d.note;
        let perfOut = d.perf;
        if (ventilateLone && d.note !== undefined && d.perf === undefined) {
          const split = ventilateTotal(d.note, ventilationStrategy);
          noteOut = split.note;
          perfOut = split.perf;
        }
        // Règle absolue : aucun perfectionnement si la note obtenue est inférieure à 10/20
        if (noteOut !== undefined && noteOut < PERF_MIN_NOTE) {
          if (perfOut !== undefined && perfOut > 0) perfCorrected++;
          perfOut = 0;
        }
        row.push(noteOut !== undefined ? noteOut : '');
        row.push(perfOut !== undefined ? perfOut : '');
      });
      rows.push(row);
    });

    const worksheet = XLSX.utils.aoa_to_sheet(rows);

    for (let r = 2; r < rows.length; r++) {
      const cellRef = XLSX.utils.encode_cell({ r, c: 0 });
      if (worksheet[cellRef]) {
        worksheet[cellRef].t = 's';
        worksheet[cellRef].z = '@';
      }
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Import_Notes');

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);

    const anneeScolaire = '20252026';
    const etablissementSlug = slugifyForFilename(user.etablissement) || 'ecole';
    const niveauSlug = slugifyForFilename(activeClass.niveau);
    const evaluationSlug = slugifyForFilename(
      EVALUATIONS.find(ev => ev.id === activeEvaluation)?.short || activeEvaluation
    );
    const fileName = `${Date.now()}_notesimportees_${anneeScolaire}${etablissementSlug}${niveauSlug}_${evaluationSlug}.xlsx`;

    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (isTrial) {
      setUser(prev => ({ ...prev, exportUsed: true }));
    }

    parcoursGuides.evenement('export-educmaster', selectedClassId);
    triggerNotif(
      `Fichier Excel (.xlsx) EducMaster généré avec succès !${perfCorrected > 0 ? ` ${perfCorrected} perfectionnement(s) ramené(s) à 0 (note inférieure à ${PERF_MIN_NOTE}/20).` : ''}`,
      'success'
    );
  };

  // --- LICENCE ---
  const computeExpirationLabel = (isoDateString, dureeMoisFallback) => {
    let d = null;
    if (isoDateString) {
      const parsed = new Date(isoDateString);
      if (!isNaN(parsed.getTime())) d = parsed;
    }
    if (!d) {
      d = new Date();
      d.setMonth(d.getMonth() + (dureeMoisFallback || 12));
    }
    return d.toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const handleActivateLicense = async () => {
    const key = licenseKeyInput.trim();
    if (!key) {
      setActivationStatus('error');
      setActivationMessage("Veuillez saisir votre clé de licence reçue par e-mail.");
      return;
    }

    setActivationStatus('validating');
    setActivationMessage("Vérification de votre licence...");

    try {
      const response = await fetch(LICENSE_API_URL, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ licenseKey: key })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        setActivationStatus('error');
        setActivationMessage(data.message || "Clé invalide ou expirée. Vérifiez votre e-mail de confirmation Chariow.");
        return;
      }

      const plan = ABONNEMENT_PLANS.find(p => p.chariowProductId === data.productId) || null;

      setUser(prev => ({
        ...prev,
        statut_abonnement: 'actif',
        planId: plan ? plan.id : null,
        plan: plan ? plan.label : 'Licence active',
        expireLe: computeExpirationLabel(data.expiresAt, plan ? plan.duree_mois : 12)
      }));

      setActivationStatus('success');
      setActivationMessage('Licence activée avec succès !');

      setTimeout(() => {
        setPaywallModal(false);
        setActivationStatus('idle');
        setActivationMessage('');
        setLicenseKeyInput('');
      }, 1500);
    } catch (err) {
      console.error(err);
      setActivationStatus('error');
      setActivationMessage("Erreur réseau. Vérifiez votre connexion internet et réessayez.");
    }
  };

  // ==========================================================
  // SCANNER IA — registre multi-pages : page de garde (Numéro ➔ Nom)
  // + pages de notes (Numéro ➔ Matière ➔ Note), jointure par le numéro
  // ==========================================================
  const resetScan = () => {
    setScanFiles([]);
    setScanStatus('idle');
    setScanResults([]);
    setScanReport(null);
    setScanErrorMsg('');
    setScanProgressMsg('');
    setScanReviewMatiere(null);
  };

  // Revient à la liste d'images (sans les perdre) pour changer un rôle puis relancer l'analyse.
  const backToScanFiles = () => {
    setScanStatus('idle');
    setScanResults([]);
    setScanReport(null);
    setScanReviewMatiere(null);
    setScanErrorMsg('');
    setScanFiles(prev => prev.map(f => f.base64 ? { ...f, status: 'pending', message: '', empty: false } : f));
  };

  const removeScanFile = (id) => {
    setScanFiles(prev => prev.filter(f => f.id !== id));
  };

  const setScanFileRole = (id, role) => {
    setScanFiles(prev => prev.map(f => f.id === id ? { ...f, role } : f));
  };

  const handleScanFilesSelected = async (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    const imageFiles = picked.filter(f => f.type.startsWith('image/'));
    if (imageFiles.length < picked.length) {
      triggerNotif("Seules les images sont acceptées (JPG, PNG, WebP...).", 'error');
    }
    const room = MAX_SCAN_FILES - scanFiles.length;
    if (room <= 0) {
      triggerNotif(`Maximum ${MAX_SCAN_FILES} images par analyse.`, 'error');
      return;
    }
    const toAdd = imageFiles.slice(0, room);
    if (imageFiles.length > room) {
      triggerNotif(`Seules ${room} image(s) supplémentaire(s) ont été retenues (maximum ${MAX_SCAN_FILES}).`, 'error');
    }

    const prepared = await Promise.all(toAdd.map(async (file, idx) => {
      const id = `scanfile-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
      const name = file.name || `Image ${idx + 1}`;
      try {
        const img = await fileToCompressedImage(file);
        return { id, name, ...img, role: 'auto', status: 'pending', message: '', empty: false };
      } catch (err) {
        return { id, name, base64: null, mediaType: null, previewUrl: null, role: 'auto', status: 'error', message: err?.message || 'Image illisible', empty: false };
      }
    }));

    setScanFiles(prev => [...prev, ...prepared].slice(0, MAX_SCAN_FILES));
    setScanStatus('idle');
    setScanResults([]);
    setScanReport(null);
    setScanErrorMsg('');
  };

  // Transforme les valeurs brutes lues (note / perf / total) en { note, perf, ventilated }.
  const resolveScanCell = (raw) => {
    let note = toNum(raw.note);
    let perf = toNum(raw.perf);
    const total = toNum(raw.total);
    let ventilated = false;

    if (note !== null && perf !== null) {
      // les deux sont lus : rien à calculer
    } else if (total !== null && total < PERF_MIN_NOTE) {
      // sous le seuil de 10/20 : tout le total va dans la note obtenue, sans perfectionnement
      note = total;
      perf = 0;
      ventilated = raw.note == null && raw.perf == null;
    } else if (note !== null && total !== null) {
      perf = clamp(round2(total - note), 0, PERF_MAX);
    } else if (perf !== null && total !== null) {
      note = Math.max(0, round2(total - perf));
    } else if (note === null && perf === null && total !== null) {
      const split = ventilateTotal(total, ventilationStrategy);
      note = split.note;
      perf = split.perf;
      ventilated = true;
    }

    if (note === null) return null;
    note = clamp(note, 0, 20);
    let perfCleared = false;
    if (perf !== null) {
      perf = clamp(perf, 0, PERF_MAX);
      if (note < PERF_MIN_NOTE && perf > 0) {
        perf = 0;
        perfCleared = true;
      }
    } else if (note < PERF_MIN_NOTE) {
      perf = 0; // note seule sous le seuil : perfectionnement fixé à 0
    }
    return { note, perf, ventilated, perfCleared };
  };

  // Jointure du registre : 1) Numéro ➔ Nom (page de garde) ➔ élève de la classe,
  // 2) Numéro ➔ Matière ➔ Note (pages de notes) ➔ cases de chaque élève.
  const buildScanRowsFromRegistre = (items, targetMatieres) => {
    const targetIds = new Set(targetMatieres.map(m => m.id));
    const students = activeClass.eleves;
    const toInt = (v) => {
      const n = toNum(v);
      return n === null ? null : Math.round(n);
    };
    const pick = (a, b) => (a !== null && a !== undefined && a !== '' ? a : b);

    // 1) Référentiel : numéro -> élève de la classe
    const refEntries = [];
    const seenNumbers = new Set();
    items.filter(it => it && it.t === 'r').forEach(it => {
      const n = toInt(it.n);
      const nom = (it.nom ?? '').toString().trim();
      if (n === null || !nom || seenNumbers.has(n)) return;
      seenNumbers.add(n);
      refEntries.push({ n, nom });
    });
    refEntries.sort((a, b) => a.n - b.n);

    const numeroToStudent = {};
    const usedIds = new Set();
    const refUnmatched = [];
    refEntries.forEach(entry => {
      const el = matchNameToStudent(entry.nom, students, usedIds);
      if (el) {
        numeroToStudent[entry.n] = el;
        usedIds.add(el.id);
      } else {
        refUnmatched.push(`n° ${entry.n} — ${entry.nom}`);
      }
    });

    // Secours explicite (case cochée par l'utilisateur) : numéro = rang dans la liste de la classe
    let usedRosterOrder = false;
    if (refEntries.length === 0 && scanUseRosterOrder) {
      students.forEach((el, idx) => { numeroToStudent[idx + 1] = el; });
      usedRosterOrder = true;
    }

    // 2) Notes : (numéro, matière) -> valeurs lues
    const raw = {};
    const unmatchedNumbers = new Set();
    const unknownColumns = new Set();
    let notesRead = 0;

    items.filter(it => it && it.t === 'n').forEach(it => {
      let mid = null;
      if (typeof it.m === 'string' && MATIERES_PRIMAIRE.some(m => m.id === it.m)) mid = it.m;
      else mid = matchMatiereFromLabel(it.l || it.m);
      if (!mid) {
        const lib = (it.l || '').toString().trim();
        if (lib) unknownColumns.add(lib);
        return;
      }
      if (!targetIds.has(mid)) return;

      const n = toInt(it.n);
      if (n === null) return;
      notesRead++;

      const student = numeroToStudent[n];
      if (!student) {
        unmatchedNumbers.add(n);
        return;
      }
      const key = `${student.id}|${mid}`;
      const prev = raw[key] || {};
      raw[key] = {
        note: pick(prev.note, it.note),
        perf: pick(prev.perf, it.perf),
        total: pick(prev.total, it.total)
      };
    });

    const rows = students.map(el => {
      const cells = {};
      targetMatieres.forEach(m => {
        const r = raw[`${el.id}|${m.id}`];
        const resolved = r ? resolveScanCell(r) : null;
        cells[m.id] = resolved
          ? { note: String(resolved.note), perf: resolved.perf === null ? '' : String(resolved.perf), include: true, ventilated: resolved.ventilated, perfCleared: resolved.perfCleared }
          : { note: '', perf: '', include: false, ventilated: false, perfCleared: false };
      });
      return { studentId: el.id, matricule: el.matricule, nom: `${el.nom} ${el.prenoms}`, cells };
    });

    const report = {
      refRead: refEntries.length,
      refMatched: refEntries.length - refUnmatched.length,
      refUnmatched,
      unmatchedNumbers: [...unmatchedNumbers].sort((a, b) => a - b),
      unknownColumns: [...unknownColumns],
      usedRosterOrder,
      notesRead,
      perfClearedCount: rows.reduce((acc, r) => acc + Object.values(r.cells).filter(c => c.perfCleared).length, 0),
      missingReferentiel: refEntries.length === 0 && !usedRosterOrder && notesRead > 0
    };

    return { rows, report };
  };

  const handleAnalyzeScan = async () => {
    const analyzable = scanFiles.filter(f => f.base64);
    if (analyzable.length === 0 || !activeClass) return;

    setScanStatus('analyzing');
    setScanErrorMsg('');
    setScanResults([]);
    setScanReport(null);
    setScanProgressMsg(`Analyse de ${analyzable.length} image(s) en parallèle...`);
    const coldStartTimer = setTimeout(() => {
      setScanProgressMsg("Le serveur se réveille peut-être (jusqu'à 60 secondes après une période d'inactivité)... Merci de patienter.");
    }, 8000);

    const targetMatieres = scanMode === 'all'
      ? MATIERES_PRIMAIRE
      : MATIERES_PRIMAIRE.filter(m => m.id === scanMatiere);
    const evaluationLabel = EVALUATIONS.find(ev => ev.id === scanEvaluation)?.label || scanEvaluation;

    setScanFiles(prev => prev.map(f => f.base64 ? { ...f, status: 'processing', message: '', empty: false } : f));

    const gate = createGate(SCAN_CONCURRENCY);
    const outcomes = await Promise.all(analyzable.map(async (file) => {
      await gate.enter();
      try {
        const promptText = buildRegistrePrompt({ role: file.role, mode: scanMode, targetMatieres, evaluationLabel });
        const rawText = await callScanApi(file, promptText);
        const items = parseJsonArrayLenient(rawText).filter(it => it && typeof it === 'object');
        const message = describeScanPage(items);
        setScanFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: 'done', message, empty: items.length === 0 } : f));
        gate.leave();
        return { ok: true, items };
      } catch (err) {
        console.error(err);
        setScanFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: 'error', message: err?.message || 'Échec', empty: false } : f));
        gate.leave();
        return { ok: false, items: [], code: err?.code || null };
      }
    }));

    clearTimeout(coldStartTimer);
    setScanProgressMsg('');

    if (!outcomes.some(o => o.ok)) {
      setScanStatus('error');
      const quotaReached = outcomes.some(o => o.code === 'QUOTA');
      const overloaded = outcomes.some(o => o.code === 'OVERLOADED');
      setScanErrorMsg(
        quotaReached
          ? "Le quota gratuit de lecture d'images est atteint pour le moment. Attendez quelques minutes (ou demain si le quota du jour est épuisé), puis réessayez avec moins d'images."
          : overloaded
            ? "Le service de lecture d'images est temporairement surchargé. Patientez une minute, puis réessayez."
            : "Aucune image n'a pu être analysée. Vérifiez la netteté des photos et votre connexion, puis réessayez."
      );
      return;
    }

    const { rows, report } = buildScanRowsFromRegistre(outcomes.flatMap(o => o.items), targetMatieres);
    const firstDetected = targetMatieres.find(m => rows.some(r => r.cells[m.id].note !== ''));
    const detectedCount = rows.reduce((acc, r) => acc + targetMatieres.filter(m => r.cells[m.id].note !== '').length, 0);

    setScanResults(rows);
    setScanReport(report);
    setScanReviewMatiere((firstDetected || targetMatieres[0]).id);
    setScanStatus('review');

    if (detectedCount === 0) {
      if (report.missingReferentiel) {
        triggerNotif("Aucune page de garde (noms) détectée : ajoutez-la, ou cochez « mes numéros suivent l'ordre de la classe ».", 'error');
      } else {
        triggerNotif("Aucune note n'a pu être rattachée à un élève. Vérifiez les détails ci-dessous.", 'error');
      }
    } else {
      const failed = outcomes.filter(o => !o.ok).length;
      triggerNotif(
        `${detectedCount} note(s) rattachée(s) aux élèves. Vérifiez avant d'enregistrer.${failed > 0 ? ` (${failed} image(s) en échec)` : ''}`,
        failed > 0 ? 'error' : 'success'
      );
    }
  };

  const updateScanCell = (studentId, mid, patch) => {
    setScanResults(prev => prev.map(r => r.studentId === studentId
      ? { ...r, cells: { ...r.cells, [mid]: { ...r.cells[mid], ...patch } } }
      : r));
  };

  // Matières présentes dans les résultats (ordre EducMaster conservé)
  const scanTargetMatieres = MATIERES_PRIMAIRE.filter(m => scanResults[0]?.cells?.[m.id]);
  const scanVisibleMatieres = scanTargetMatieres.filter(m =>
    scanTargetMatieres.length === 1 || scanResults.some(r => r.cells[m.id]?.note !== '')
  );
  const activeReviewMatiere =
    scanVisibleMatieres.find(m => m.id === scanReviewMatiere)?.id || scanVisibleMatieres[0]?.id || null;
  const scanDetectedCount = scanResults.reduce(
    (acc, r) => acc + scanTargetMatieres.filter(m => r.cells[m.id]?.note !== '').length, 0
  );

  const handleApplyScanResults = () => {
    const writes = [];
    for (const row of scanResults) {
      for (const m of scanTargetMatieres) {
        const cell = row.cells[m.id];
        if (!cell || !cell.include || cell.note === '') continue;
        const n = parseFloat(cell.note);
        if (isNaN(n) || n < 0 || n > 20) {
          triggerNotif(`Note invalide pour ${row.nom} (${m.short}) : doit être entre 0 et 20.`, 'error');
          return;
        }
        let p;
        if (cell.perf !== '') {
          p = parseFloat(cell.perf);
          if (isNaN(p) || p < 0 || p > PERF_MAX) {
            triggerNotif(`Perfectionnement invalide pour ${row.nom} (${m.short}) : doit être entre 0 et ${PERF_MAX}.`, 'error');
            return;
          }
        }
        if (n < PERF_MIN_NOTE) p = 0; // règle : aucun perfectionnement sous 10/20
        writes.push({ studentId: row.studentId, mid: m.id, note: n, perf: p });
      }
    }

    if (writes.length === 0) {
      triggerNotif("Aucune note cochée à enregistrer.", 'error');
      return;
    }

    setNotes(prev => {
      const classData = { ...(prev[selectedClassId] || {}) };
      const nextEval = { ...(classData[scanEvaluation] || {}) };
      writes.forEach(w => {
        nextEval[w.mid] = { ...(nextEval[w.mid] || {}), [w.studentId]: { note: w.note, perf: w.perf } };
      });
      classData[scanEvaluation] = nextEval;
      return { ...prev, [selectedClassId]: classData };
    });

    parcoursGuides.evenement('scan-applique', selectedClassId);
    parcoursGuides.evenement('note-enregistree', selectedClassId);
    const nbMatieres = new Set(writes.map(w => w.mid)).size;
    triggerNotif(`${writes.length} note(s) enregistrée(s) sur ${nbMatieres} matière(s).`, 'success');
    resetScan();
  };

  // --- ENRÔLEMENT : saisie vocale ---
  const handleEnrolVoiceField = (field) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      triggerNotif("La reconnaissance vocale n'est pas supportée sur ce navigateur.", 'error');
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = 'fr-FR';
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setEnrolIsListening(true);
      setEnrolVoiceField(field);
      setEnrolVoiceStatus("Écoute active... Parlez maintenant.");
    };
    rec.onresult = (event) => {
      const text = event.results[0][0].transcript.trim();
      if (field === 'nom') {
        setEnrolNom(text.toUpperCase());
        setEnrolVoiceStatus(`Nom détecté : "${text}"`);
      } else if (field === 'prenoms') {
        setEnrolPrenoms(text);
        setEnrolVoiceStatus(`Prénoms détectés : "${text}"`);
      } else if (field === 'lieuNaissance') {
        setEnrolLieuNaissance(text);
        setEnrolVoiceStatus(`Lieu de naissance détecté : "${text}"`);
      } else if (field === 'telephone') {
        const digitsOnly = text.replace(/\D/g, '');
        setEnrolTelephone(digitsOnly || text);
        setEnrolVoiceStatus(`Téléphone détecté : "${digitsOnly || text}"`);
      }
    };
    rec.onerror = () => {
      setEnrolVoiceStatus("Une erreur est survenue lors de l'écoute.");
      setEnrolIsListening(false);
    };
    rec.onend = () => {
      setEnrolIsListening(false);
      setEnrolVoiceField(null);
    };
    rec.start();
  };

  const handleAddEnrolement = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!enrolNom.trim() || !enrolPrenoms.trim()) {
      triggerNotif("Veuillez remplir au moins le nom et le prénom.", 'error');
      return;
    }
    const newCandidate = {
      id: `enrol-${Date.now()}`,
      nom: enrolNom.toUpperCase(),
      prenoms: enrolPrenoms,
      sexe: enrolSexe,
      nationalite: enrolNationalite.trim() || 'Béninoise',
      dateNaissance: enrolDateNaissance,
      lieuNaissance: enrolLieuNaissance,
      telephone: enrolTelephone
    };
    setEnrolements(prev => [...prev, newCandidate]);
    setEnrolNom('');
    setEnrolPrenoms('');
    setEnrolSexe('M');
    setEnrolNationalite('Béninoise');
    setEnrolDateNaissance('');
    setEnrolLieuNaissance('');
    setEnrolTelephone('');
    triggerNotif(`${newCandidate.nom} ${newCandidate.prenoms} ajouté(e) à la liste d'enrôlement.`, 'success');
  };

  const handleDeleteEnrolement = (id) => {
    setEnrolements(prev => prev.filter(c => c.id !== id));
    triggerNotif("Candidat retiré de la liste d'enrôlement.");
  };

  // --- ENRÔLEMENT : scanner dédié ---
  const handleEnrolScanFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      triggerNotif("Veuillez sélectionner un fichier image.", 'error');
      return;
    }
    try {
      const img = await fileToCompressedImage(file);
      setEnrolScanImage(img);
      setEnrolScanStatus('idle');
      setEnrolScanResults([]);
      setEnrolScanErrorMsg('');
    } catch (err) {
      triggerNotif(err?.message || "Impossible de lire cette image.", 'error');
    }
  };

  const resetEnrolScan = () => {
    setEnrolScanImage(null);
    setEnrolScanStatus('idle');
    setEnrolScanResults([]);
    setEnrolScanErrorMsg('');
  };

  const handleAnalyzeEnrolScan = async () => {
    if (!enrolScanImage) return;
    setEnrolScanStatus('analyzing');
    setEnrolScanErrorMsg('');
    setEnrolScanProgressMsg("Analyse en cours...");

    const coldStartTimer = setTimeout(() => {
      setEnrolScanProgressMsg("Le serveur se réveille peut-être (jusqu'à 60 secondes après une période d'inactivité)... Merci de patienter.");
    }, 5000);

    try {
      const promptText = `Tu analyses la photo d'une fiche d'enrôlement scolaire manuscrite ou imprimée, utilisée au Bénin pour inscrire de nouveaux élèves du Primaire.
Pour chaque élève identifiable sur la feuille, extrais : Nom, Prénom(s), Sexe (M ou F), Nationalité, Date de naissance (au format JJ/MM/AAAA), Lieu de naissance, Téléphone des parents.
Réponds UNIQUEMENT avec un tableau JSON valide, sans aucun texte autour, sans balises markdown, au format exact suivant :
[{"nom":"AFFO","prenoms":"Carina","sexe":"F","nationalite":"Béninoise","dateNaissance":"07/11/2016","lieuNaissance":"Houédogli","telephone":"151211364"}]
Si une information est illisible ou absente, mets une chaîne vide "" pour ce champ. Si tu ne peux identifier aucune ligne avec certitude, réponds avec un tableau vide [].`;

      const raw = await callScanApi(enrolScanImage, promptText);
      const parsedArr = parseJsonArrayLenient(raw);

      const results = (Array.isArray(parsedArr) ? parsedArr : []).map((p, idx) => ({
        tempId: `escan-${Date.now()}-${idx}`,
        nom: (p.nom || '').toString().toUpperCase(),
        prenoms: (p.prenoms || '').toString(),
        sexe: (p.sexe === 'F' || p.sexe === 'M') ? p.sexe : 'M',
        nationalite: (p.nationalite || 'Béninoise').toString(),
        dateNaissance: (p.dateNaissance || '').toString(),
        lieuNaissance: (p.lieuNaissance || '').toString(),
        telephone: (p.telephone || '').toString(),
        include: true
      }));

      setEnrolScanResults(results);
      setEnrolScanStatus('review');

      if (results.length === 0) {
        triggerNotif("Aucun élève n'a pu être identifié automatiquement. Vous pouvez les saisir manuellement.", 'error');
      } else {
        triggerNotif(`${results.length} élève(s) détecté(s). Vérifiez avant d'ajouter à la liste.`, 'success');
      }
    } catch (err) {
      console.error(err);
      setEnrolScanStatus('error');
      setEnrolScanErrorMsg(err?.message || "L'analyse a échoué. Vérifiez la netteté de la photo et réessayez.");
    } finally {
      clearTimeout(coldStartTimer);
      setEnrolScanProgressMsg('');
    }
  };

  const updateEnrolScanResultField = (tempId, field, value) => {
    setEnrolScanResults(prev => prev.map(r => r.tempId === tempId ? { ...r, [field]: value } : r));
  };

  const handleApplyEnrolScanResults = () => {
    const toApply = enrolScanResults.filter(r => r.include && r.nom.trim());
    if (toApply.length === 0) {
      triggerNotif("Aucun élève coché à ajouter.", 'error');
      return;
    }
    const newCandidates = toApply.map(r => ({
      id: `enrol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nom: r.nom, prenoms: r.prenoms, sexe: r.sexe, nationalite: r.nationalite,
      dateNaissance: r.dateNaissance, lieuNaissance: r.lieuNaissance, telephone: r.telephone
    }));
    setEnrolements(prev => [...prev, ...newCandidates]);
    triggerNotif(`${newCandidates.length} élève(s) ajouté(s) à la liste d'enrôlement.`, 'success');
    resetEnrolScan();
  };

  const exportEnrolementsToEducMaster = () => {
    if (user.statut_abonnement === 'demo') {
      setPaywallModal(true);
      return;
    }
    if (enrolements.length === 0) {
      triggerNotif("Aucun élève à enrôler dans la liste.", 'error');
      return;
    }
    const rows = [
      ['Matricule', 'Nom', 'Prénom(s)', 'Sexe', 'Nationalité', 'Date de naissance', 'Lieu de naissance', 'Téléphones parents']
    ];
    enrolements.forEach(c => {
      rows.push(['', c.nom, c.prenoms, c.sexe, c.nationalite, c.dateNaissance, c.lieuNaissance, c.telephone]);
    });
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Enrolement');
    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);

    const anneeScolaire = '20252026';
    const etablissementSlug = slugifyForFilename(user.etablissement) || 'ecole';
    const niveauSlug = slugifyForFilename(activeClass?.niveau || 'Classe');
    link.setAttribute("download", `${Date.now()}_enrolement_${anneeScolaire}${etablissementSlug}${niveauSlug}.xlsx`);

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    triggerNotif("Fichier Excel (.xlsx) d'enrôlement généré avec succès !", 'success');
  };

  // --- ÉTABLISSEMENT / FICHES ---
  const handleLockEtablissement = () => {
    if (!user.etablissement.trim()) {
      triggerNotif("Veuillez renseigner le nom de votre établissement avant de verrouiller.", 'error');
      return;
    }
    if (!confirm("Une fois verrouillé, le nom de l'établissement ne pourra plus être modifié sans passer par le support. Confirmer ?")) return;
    setUser(prev => ({ ...prev, etablissementVerrouille: true }));
    triggerNotif("Établissement verrouillé avec succès.", 'success');
  };

  // Restauration depuis le cloud : remplace les classes, notes et réglages de CET appareil
  // (la confirmation est demandée dans la carte de sauvegarde, avant tout appel à cette fonction).
  const restaurerDepuisLeCloud = (etat) => {
    setClasses(
      etat.classes.length > 0
        ? etat.classes
        : [{ id: 'class-1', nom: 'CM2 Émeraude', niveau: 'CM2', eleves: ELEVES_INITIAL_CM2 }]
    );
    setNotes(etat.notes);
    setVentilationStrategy(etat.ventilationStrategy);
    setSelectedClassId(etat.classes[0]?.id || 'class-1');
    setCurrentSaisieIndex(0);
    triggerNotif('Sauvegarde restaurée sur cet appareil.', 'success');
  };

  const handleOpenFiches = () => {
    setMenuOpen(false);
    if (!isPremiumPlan) {
      triggerNotif("Les fiches pédagogiques sont réservées à la formule 5 Ans VIP.", 'error');
      setPaywallModal(true);
      return;
    }
    window.open(FICHES_PEDAGOGIQUES_URL, '_blank', 'noopener,noreferrer');
  };

  // --- ASSISTANT IA ---
  // --- ASSISTANT : captures d'écran jointes (bouton trombone ou Ctrl+V) ---
  const addAssistantImages = async (files) => {
    const imgs = (files || []).filter(f => f && f.type && f.type.startsWith('image/'));
    if (imgs.length === 0) return;
    const room = ASSISTANT_MAX_IMAGES - assistantImagesRef.current.length;
    if (room <= 0) {
      triggerNotif(`Maximum ${ASSISTANT_MAX_IMAGES} captures par message.`, 'error');
      return;
    }
    if (imgs.length > room) {
      triggerNotif(`Seules ${room} capture(s) supplémentaire(s) ont été retenues (maximum ${ASSISTANT_MAX_IMAGES}).`, 'error');
    }
    setAssistantImgBusy(true);
    try {
      const prepared = await Promise.all(imgs.slice(0, room).map(async (file, idx) => {
        const img = await fileToCompressedImage(file);
        return { id: `aimg-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`, ...img };
      }));
      setAssistantImages(prev => [...prev, ...prepared].slice(0, ASSISTANT_MAX_IMAGES));
    } catch (err) {
      triggerNotif(err?.message || "Impossible de lire cette image.", 'error');
    } finally {
      setAssistantImgBusy(false);
    }
  };

  // Coller une capture d'écran (Ctrl+V) pendant que l'assistant est ouvert
  useEffect(() => {
    if (!assistantOpen) return undefined;
    const onPaste = (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const files = items
        .filter(it => it.kind === 'file' && it.type.startsWith('image/'))
        .map(it => it.getAsFile())
        .filter(Boolean);
      if (files.length > 0) {
        e.preventDefault();
        addAssistantImages(files);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistantOpen]);

  const parseAssistantContent = (content) => {
    const match = content.match(/\[ACTION:tab=([a-z]+)\]/i);
    if (match && VALID_TABS.includes(match[1].toLowerCase())) {
      return { text: content.replace(match[0], '').trim(), actionTab: match[1].toLowerCase() };
    }
    return { text: content, actionTab: null };
  };

  const handleSendAssistantMessage = async (textOverride) => {
    const typed = (textOverride ?? assistantInput).trim();
    const attached = assistantImages;
    const text = typed || (attached.length > 0 ? "Peux-tu analyser cette capture d'écran et m'aider à résoudre le problème ?" : '');
    if (!text || assistantLoading || assistantImgBusy) return;

    const userMsg = {
      role: 'user',
      content: text,
      images: attached.map(im => ({ base64: im.base64, mediaType: im.mediaType, previewUrl: im.previewUrl }))
    };
    const updatedHistory = [...assistantMessages, userMsg];
    setAssistantMessages(updatedHistory);
    setAssistantInput('');
    setAssistantImages([]);
    setAssistantLoading(true);

    try {
      // Seule la dernière capture jointe est envoyée en entier ; les précédentes sont résumées en texte
      const payloadMessages = updatedHistory.map((m, i) => {
        const isLast = i === updatedHistory.length - 1;
        if (m.images && m.images.length > 0) {
          return isLast
            ? { role: m.role, content: m.content, images: m.images.map(im => ({ base64: im.base64, mediaType: im.mediaType })) }
            : { role: m.role, content: `${m.content}\n[Une capture d'écran était jointe à ce message.]` };
        }
        return { role: m.role, content: m.content };
      });

      const response = await fetch(ASSISTANT_API_URL, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          messages: payloadMessages,
            stream: true,
          context: {
            activeTab,
            statutAbonnement: user.statut_abonnement,
            planLabel: user.plan,
            niveau: activeClass?.niveau,
            isTrial
          }
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Erreur serveur : ${response.status}`);
        }

        // Réponse progressive : le serveur envoie le texte morceau par morceau (une ligne JSON par morceau)
        if ((response.headers.get('content-type') || '').includes('ndjson') && response.body) {
          const lecteur = response.body.getReader();
          const decodeur = new TextDecoder();
          let tampon = '';
          let texte = '';
          const montrer = () =>
            setAssistantMessages(prev => {
              const dernier = prev[prev.length - 1];
              const suivant = { role: 'assistant', content: texte, streaming: true };
              return dernier && dernier.streaming ? [...prev.slice(0, -1), suivant] : [...prev, suivant];
            });
          try {
            for (;;) {
              const { done, value } = await lecteur.read();
              if (done) break;
              tampon += decodeur.decode(value, { stream: true });
              let fin = tampon.indexOf('\n');
              while (fin >= 0) {
                const ligne = tampon.slice(0, fin).trim();
                tampon = tampon.slice(fin + 1);
                fin = tampon.indexOf('\n');
                if (!ligne) continue;
                let evenement = null;
                try {
                  evenement = JSON.parse(ligne);
                } catch (e) {
                  continue;
                }
                if (evenement && typeof evenement.t === 'string') {
                  texte += evenement.t;
                  montrer();
                } else if (evenement && evenement.error) {
                  throw new Error(evenement.error);
                }
              }
            }
          } finally {
            setAssistantMessages(prev => prev.map(m => (m.streaming ? { role: m.role, content: m.content } : m)));
          }
          if (!texte.trim()) throw new Error("Désolé, je n'ai pas pu générer de réponse. Réessayez.");
          return;
        }

        const data = await response.json();
        const replyText = typeof data.content === 'string' && data.content.trim()
        ? data.content
        : "Désolé, je n'ai pas pu générer de réponse. Réessayez.";

      setAssistantMessages(prev => [...prev, { role: 'assistant', content: replyText }]);
    } catch (err) {
      console.error(err);
      setAssistantMessages(prev => [...prev, {
        role: 'assistant',
        content: err instanceof TypeError
          ? "Impossible de joindre le serveur. Vérifiez votre connexion internet, puis réessayez."
          : (err?.message || "Une erreur est survenue. Réessayez dans un instant.")
      }]);
    } finally {
      setAssistantLoading(false);
    }
  };

  useEffect(() => {
    if (assistantScrollRef.current) {
      assistantScrollRef.current.scrollTop = assistantScrollRef.current.scrollHeight;
    }
  }, [assistantMessages, assistantLoading]);

  // Sous 10/20, le champ Perfectionnement est bloqué à 0 (règle absolue)
  const saisieNoteVal = parseFloat(tempNote);
  const noteBelowThreshold = tempNote !== '' && !isNaN(saisieNoteVal) && saisieNoteVal < PERF_MIN_NOTE;

  // --- Aperçu de la ventilation en mode "note totale" (saisie) ---
  const saisieSplitPreview = (() => {
    if (!saisieTotalMode || tempNote === '') return null;
    const t = parseFloat(tempNote);
    if (isNaN(t) || t < 0 || t > 20) return null;
    return ventilateTotal(t, ventilationStrategy);
  })();

  const renderVentilationSelect = () => (
    <div>
      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 px-1 flex items-center gap-1">
        <Wand2 className="w-3 h-3 text-amber-400" />
        Ventilation de la note totale
      </label>
      <select
        value={ventilationStrategy}
        onChange={(e) => setVentilationStrategy(e.target.value)}
        className="w-full bg-slate-900 border border-slate-800 text-slate-200 text-xs font-bold rounded-xl px-3 py-2.5 focus:outline-none focus:border-indigo-500"
      >
        {VENTILATION_STRATEGIES.map(s => (<option key={s.id} value={s.id}>{s.label}</option>))}
      </select>
      <p className="text-[10px] text-slate-500 mt-1.5 px-1">Total = note de composition + performance (maximum {PERF_MAX}). Aucun perfectionnement si la note est inférieure à {PERF_MIN_NOTE}/20.</p>
    </div>
  );

  // ==========================================================
  // LANDING PAGE
  // ==========================================================
  // Visiteur qui a choisi "Se connecter" ou "Créer un compte" depuis la page d'accueil
  if (!authUser && authView) {
    return <AuthScreen initialMode={authView} onBack={() => setAuthView(null)} />;
  }

  if (!hasEnteredApp) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 font-sans overflow-x-hidden">

        <div className="relative z-20 flex justify-end gap-2 px-4 pt-4">
          {authUser ? (
            <button
              onClick={() => setHasEnteredApp(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition-colors"
            >
              Ouvrir l'application
            </button>
          ) : (
            <>
              <button
                onClick={() => setAuthView('login')}
                className="bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition-colors"
              >
                Se connecter
              </button>
              <button
                onClick={() => setAuthView('signup')}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition-colors"
              >
                Créer un compte
              </button>
            </>
          )}
        </div>

        <section className="relative px-4 pt-10 pb-16 sm:pt-16 sm:pb-24 overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

          <div className="max-w-4xl mx-auto text-center relative z-10 space-y-6">
            <div className="inline-flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Spécial Enseignants du Primaire — Bénin
            </div>

            <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight">
              <span className="bg-gradient-to-r from-white via-slate-200 to-indigo-400 bg-clip-text text-transparent">
                Gagnez des heures
              </span>
              <br />
              <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-amber-400 bg-clip-text text-transparent">
                sur la gestion de vos notes
              </span>
            </h1>

            <p className="text-slate-400 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
              MastaNote AI+ transforme la saisie des notes en un jeu d'enfant : dictez vos notes à voix haute,
              scannez une feuille manuscrite, ou importez directement votre fichier EducMaster — puis exportez
              en un clic, au format exact accepté par la plateforme officielle.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
              <button
                onClick={() => setHasEnteredApp(true)}
                className="w-full sm:w-auto bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white font-bold text-base px-8 py-4 rounded-2xl shadow-2xl shadow-indigo-900/40 flex items-center justify-center gap-2 transition-all"
              >
                <BookOpen className="w-5 h-5" />
                {authUser ? "Accéder à l'application" : 'Créer mon compte gratuit'}
              </button>
              <a
                href={ABONNEMENT_PLANS.find(p => p.id === '5ans')?.chariowCheckoutUrl || BOUTIQUE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-white font-bold text-base px-8 py-4 rounded-2xl flex items-center justify-center gap-2 transition-all"
              >
                <Library className="w-5 h-5" />
                Découvrir nos fiches pédagogiques
              </a>
            </div>

            <p className="text-xs text-slate-500 pt-2">Aucune carte bancaire requise pour commencer — testez gratuitement.</p>

            <div className="pt-10 flex justify-center">
              <PhoneMockup />
            </div>
          </div>
        </section>

        <section className="px-4 pb-16">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-center text-2xl sm:text-3xl font-black text-white mb-2">Tout ce qu'il vous faut, en une seule app</h2>
            <p className="text-center text-slate-400 text-sm mb-10 max-w-xl mx-auto">Conçue spécifiquement pour le format EducMaster Bénin, du CI au CM2.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { icon: Mic, title: 'Saisie Vocale IA', desc: "Dictez vos notes à voix haute, sans jamais toucher le clavier.", bg: 'bg-indigo-500/10', text: 'text-indigo-400' },
                { icon: Camera, title: 'Scanner Intelligent', desc: "Photographiez jusqu'à 5 pages de registre : l'IA rattache chaque note à son élève grâce au numéro d'ordre.", bg: 'bg-purple-500/10', text: 'text-purple-400' },
                { icon: Upload, title: 'Import EducMaster', desc: "Importez votre liste d'élèves (CSV, Excel) en un clic, sans ressaisie.", bg: 'bg-violet-500/10', text: 'text-violet-400' },
                { icon: Download, title: 'Export 100% Compatible', desc: "Générez le fichier exact accepté par le portail officiel EducMaster.", bg: 'bg-emerald-500/10', text: 'text-emerald-400' }
              ].map((feat, i) => (
                <div key={i} className="bg-slate-950 border border-slate-800/80 rounded-2xl p-5 hover:border-indigo-500/40 transition-colors">
                  <div className={`inline-flex p-3 rounded-xl mb-4 ${feat.bg} ${feat.text}`}>
                    <feat.icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-white text-sm mb-1.5">{feat.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 pb-20">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-center text-2xl sm:text-3xl font-black text-white mb-2">Des formules pensées pour les enseignants</h2>
            <p className="text-center text-slate-400 text-sm mb-10">Paiement sécurisé via Chariow — activez votre licence en quelques secondes.</p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {ABONNEMENT_PLANS.map(plan => (
                <div
                  key={plan.id}
                  className={`relative rounded-2xl p-6 border flex flex-col ${
                    plan.premiumFiches
                      ? 'bg-amber-500/5 border-amber-500/40 ring-1 ring-amber-500/20'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  {plan.premiumFiches && (
                    <span className="absolute -top-3 right-5 bg-amber-500 text-slate-950 text-[10px] font-black uppercase px-2.5 py-1 rounded-full">
                      Meilleur choix
                    </span>
                  )}
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{plan.tagline}</span>
                  <p className={`text-3xl font-black mt-2 ${plan.premiumFiches ? 'text-amber-400' : 'text-white'}`}>
                    {plan.prix.toLocaleString('fr-FR')} F
                    <span className="text-xs font-medium text-slate-500"> / {plan.label}</span>
                  </p>
                  <ul className="text-xs text-slate-300 space-y-2 mt-5 mb-6 flex-1">
                    {plan.avantages.map((av, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{av}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => setHasEnteredApp(true)}
                    className={`text-center text-sm font-bold py-3 rounded-xl transition-all ${
                      plan.premiumFiches
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:opacity-95'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    }`}
                  >
                    Commencer
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 pb-16">
          <div className="max-w-3xl mx-auto bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 border border-indigo-500/20 rounded-3xl p-8 sm:p-12 text-center shadow-2xl">
            <h2 className="text-2xl sm:text-3xl font-black text-white mb-3">Prêt à simplifier votre quotidien ?</h2>
            <p className="text-slate-400 text-sm mb-8 max-w-lg mx-auto">
              Rejoignez les enseignants qui ont déjà transformé leur gestion des notes avec MastaNote AI+.
            </p>
            <button
              onClick={() => setHasEnteredApp(true)}
              className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white font-bold text-base px-8 py-4 rounded-2xl shadow-xl shadow-indigo-900/30 inline-flex items-center gap-2 transition-all"
            >
              <BookOpen className="w-5 h-5" />
              {authUser ? 'Lancer MastaNote AI+' : 'Créer mon compte gratuit'}
            </button>
          </div>
        </section>

        <footer className="px-4 py-6 text-center text-xs text-slate-500 border-t border-slate-800/80">
          © 2026 MastaNote AI+ - Spécial Primaire Bénin (CI à CM2). Tous droits réservés.
        </footer>
      </div>
    );
  }

  // ==========================================================
  // TABLEAU DE BORD PRINCIPAL
  // ==========================================================
  const drawerItemClass = "w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-slate-200 hover:bg-slate-900 transition-colors text-left";
  const navCount = (id) => (id === 'eleves' ? (activeClass?.eleves.length || 0) : id === 'enrolement' ? enrolements.length : null);
  const listPreview = (arr, max = 8) => `${arr.slice(0, max).join(' ; ')}${arr.length > max ? ` (+${arr.length - max})` : ''}`;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">

      {updateInfo && (
        <div className="fixed bottom-24 sm:bottom-4 left-1/2 transform -translate-x-1/2 z-50 w-[92vw] max-w-md bg-slate-950 border border-indigo-500/40 shadow-2xl rounded-2xl px-4 py-3.5 flex items-center gap-3">
          <div className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 p-2 rounded-xl shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-white">Nouvelle version disponible</p>
            <p className="text-[11px] text-slate-400">Rechargez pour profiter des dernières améliorations.</p>
          </div>
          <button
            onClick={() => { updateInfo.activateUpdate(); setUpdateInfo(null); }}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl shrink-0 transition-colors"
          >Recharger</button>
          <button
            onClick={() => setUpdateInfo(null)}
            className="text-slate-500 hover:text-slate-300 text-lg font-bold px-1 shrink-0"
            title="Plus tard"
          >✕</button>
        </div>
      )}

      {notif && (
        <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 z-[60] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 border text-sm transition-all duration-300 animate-bounce max-w-[90vw] ${
          notif.type === 'success' ? 'bg-emerald-950 border-emerald-500 text-emerald-200' : 'bg-rose-950 border-rose-500 text-rose-200'
        }`}>
          <CheckCircle className="w-5 h-5 shrink-0" />
          <span>{notif.message}</span>
        </div>
      )}

      {/* ---------------- EN-TÊTE ÉPURÉE ---------------- */}
      <header className="bg-slate-950 border-b border-slate-800 sticky top-0 z-40 px-4 py-3 shadow-lg">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setHasEnteredApp(false)}
              className="bg-gradient-to-tr from-indigo-600 to-purple-600 p-2.5 rounded-xl shadow-md shadow-indigo-900/30 shrink-0"
              title="Retour à l'accueil"
            >
              <BookOpen className="w-6 h-6 text-white" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-indigo-400 bg-clip-text text-transparent">
                  MastaNote AI+
                </h1>
                <span className="hidden sm:inline text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 rounded-full font-semibold uppercase tracking-wider">
                  Primaire CI-CM2
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400">Révolution EducMaster Bénin</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={SECONDAIRE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="relative hidden md:flex bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold text-xs px-3.5 py-2 rounded-xl items-center gap-1.5 hover:opacity-95 transition-all shadow-lg shadow-violet-900/20"
              title="Accéder à MastaNote AI+ (Secondaire)"
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              MastaNote Secondaire
              <span className="absolute -top-2 -right-2 bg-amber-400 text-slate-950 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase shadow-md tracking-wide">
                Nouveau
              </span>
            </a>

            {!isTrial && (
              <span className="hidden sm:flex bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs px-3 py-1.5 rounded-xl items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                Premium ({user.plan})
              </span>
            )}

            <button
              onClick={() => setMenuOpen(true)}
              className="p-2 rounded-xl border border-slate-800 hover:bg-slate-900 text-slate-300 transition-colors"
              title="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* ---------------- TIROIR (MENU) ---------------- */}
      {menuOpen && (
        <div className="fixed inset-0 z-[55]">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <aside className="absolute right-0 top-0 h-full w-[85vw] max-w-xs bg-slate-950 border-l border-slate-800 shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800 shrink-0">
              <span className="font-bold text-white text-sm">Menu</span>
              <button onClick={() => setMenuOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Compte</p>
                <p className="text-sm font-bold text-white mt-0.5 truncate">{user.nom}</p>
                {authUser?.email && <p className="text-[11px] text-slate-500 truncate">{authUser.email}</p>}
                <p className="text-xs text-slate-400 mt-1">
                  {isTrial ? 'Mode essai gratuit' : `Premium — ${user.plan}`}
                </p>
                {isTrial && (
                  <button
                    onClick={() => { setMenuOpen(false); setPaywallModal(true); }}
                    className="mt-3 w-full bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs py-2 rounded-xl"
                  >
                    S'abonner
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1">Raccourcis</p>
                <a href={SECONDAIRE_URL} target="_blank" rel="noopener noreferrer" className={drawerItemClass} onClick={() => setMenuOpen(false)}>
                  <GraduationCap className="w-4 h-4 text-fuchsia-400" />
                  <span className="flex-1">MastaNote Secondaire</span>
                  <span className="bg-amber-400 text-slate-950 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase">Nouveau</span>
                </a>
                <button onClick={handleOpenFiches} className={drawerItemClass}>
                  <Download className="w-4 h-4 text-amber-400" />
                  <span className="flex-1">Télécharger Vos Fiches</span>
                  {!isPremiumPlan && <Lock className="w-3.5 h-3.5 text-slate-500" />}
                </button>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1">Application</p>
                <button onClick={() => { setMenuOpen(false); setReportsOpen(true); }} className={drawerItemClass}>
                  <FileSpreadsheet className="w-4 h-4 text-indigo-400" />
                  Rapports d'étape
                </button>
                {STUDIO_PHOTO_ACTIVE && (
                  <button onClick={() => { setMenuOpen(false); setStudioPhotoOpen(true); }} className={drawerItemClass}>
                    <IconeStudioPhoto className="w-4 h-4 text-sky-400" />
                    Studio Photo EducMaster
                  </button>
                )}
                {AFFILIATION_ACTIVE && (
                  <button onClick={() => { setMenuOpen(false); setAffiliationOpen(true); }} className={drawerItemClass}>
                    <IconeAffiliation className="w-4 h-4 text-emerald-400" />
                    Gagner 30 %
                  </button>
                )}
                <button onClick={() => goToTab('parametres')} className={drawerItemClass}>
                  <Settings className="w-4 h-4 text-slate-400" />
                  Paramètres
                </button>
                <button onClick={() => { setMenuOpen(false); signOutUser(); }} className={drawerItemClass}>
                  <LogOut className="w-4 h-4 text-rose-400" />
                  Se déconnecter
                </button>
                <button onClick={() => { setMenuOpen(false); setHasEnteredApp(false); }} className={drawerItemClass}>
                  <BookOpen className="w-4 h-4 text-slate-400" />
                  Page d'accueil
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ---------------- BARRE CLASSE ---------------- */}
      <section className="bg-slate-950/50 border-b border-slate-800/80 px-4 py-2.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 max-w-xs min-w-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider hidden sm:inline">Classe :</span>
            <select
              value={selectedClassId}
              onChange={(e) => { setSelectedClassId(e.target.value); setCurrentSaisieIndex(0); }}
              className="bg-slate-900 border border-slate-800 text-slate-200 text-sm rounded-xl px-3 py-1.5 focus:outline-none focus:border-indigo-500 w-full"
            >
              {classes.map(c => (
                <option key={c.id} value={c.id}>{c.nom} ({c.niveau})</option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowAddClassModal(true)}
              className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-indigo-400 font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle classe</span>
            </button>
            <button
              onClick={() => setClassMenuOpen(o => !o)}
              className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 p-1.5 rounded-xl transition-colors"
              title="Plus d'actions"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {classMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setClassMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-2 z-40 w-52 bg-slate-950 border border-slate-800 rounded-xl shadow-2xl p-1.5">
                  <button
                    onClick={handleDeleteClass}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-950/50 transition-colors text-left"
                  >
                    <Trash2 className="w-4 h-4" />
                    Supprimer la classe active
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 pb-24 sm:pb-6 flex flex-col gap-6">

        {showAddClassModal && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl">
              <h3 className="font-bold text-lg text-white mb-4 flex items-center gap-2">
                <Plus className="text-indigo-400" />
                Créer une nouvelle classe
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Nom de la classe (ex: CM2 Diamant)</label>
                  <input
                    type="text" required placeholder="Saisissez le nom"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Niveau d'études (EducMaster)</label>
                  <select
                    value={newClassNiveau}
                    onChange={(e) => setNewClassNiveau(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  >
                    {CLASSES_PRIMAIRE.map(lvl => (<option key={lvl} value={lvl}>{lvl}</option>))}
                  </select>
                </div>
                <div className="flex gap-2 justify-end pt-2">
                  <button type="button" onClick={() => setShowAddClassModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white">Annuler</button>
                  <button type="button" onClick={handleCreateClass} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-5 py-2 rounded-xl transition-colors">Créer la classe</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {paywallModal && (
          <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 w-full max-w-4xl shadow-2xl relative my-8">
              <button
                onClick={() => { setPaywallModal(false); setActivationStatus('idle'); setActivationMessage(''); }}
                className="absolute top-4 right-4 text-slate-400 hover:text-white text-lg font-bold"
              >✕</button>

              <div className="text-center mb-6">
                <div className="inline-flex bg-amber-500/10 text-amber-500 border border-amber-500/20 p-3 rounded-2xl mb-3">
                  <CreditCard className="w-8 h-8" />
                </div>
                <h3 className="font-extrabold text-2xl text-white">Rejoignez MastaNote AI+</h3>
                <p className="text-sm text-slate-400 mt-1">Choisissez votre formule ci-dessous. Le paiement se fait sur la page sécurisée Chariow.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                {ABONNEMENT_PLANS.map(plan => (
                  <div
                    key={plan.id}
                    className={`relative rounded-2xl p-5 border flex flex-col ${
                      plan.premiumFiches ? 'bg-amber-500/5 border-amber-500/40 ring-1 ring-amber-500/20' : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    {plan.premiumFiches && (
                      <span className="absolute -top-3 right-4 bg-amber-500 text-slate-950 text-[10px] font-black uppercase px-2.5 py-1 rounded-full">Meilleur choix</span>
                    )}
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{plan.tagline}</span>
                    <p className={`text-2xl font-black mt-1.5 ${plan.premiumFiches ? 'text-amber-400' : 'text-white'}`}>
                      {plan.prix.toLocaleString('fr-FR')} F
                      <span className="text-xs font-medium text-slate-500"> / {plan.label}</span>
                    </p>
                    <ul className="text-xs text-slate-300 space-y-1.5 mt-4 mb-5 flex-1">
                      {plan.avantages.map((av, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{av}</span>
                        </li>
                      ))}
                    </ul>
                    <a
                      href={plan.chariowCheckoutUrl} target="_blank" rel="noopener noreferrer"
                      className={`text-center text-sm font-bold py-2.5 rounded-xl transition-all ${
                        plan.premiumFiches ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:opacity-95' : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >S'abonner ({plan.label})</a>
                  </div>
                ))}
              </div>

              <div className="bg-slate-950/60 rounded-2xl p-5 border border-slate-800/80 max-w-lg mx-auto">
                <h4 className="font-bold text-white text-sm mb-1">Vous avez déjà payé sur Chariow ?</h4>
                <p className="text-xs text-slate-400 mb-4">Saisissez la clé de licence reçue par e-mail après votre paiement pour l'activer ici.</p>

                <div className="flex gap-2">
                  <input
                    type="text" placeholder="Ex : ABC-123-XYZ-789"
                    value={licenseKeyInput}
                    onChange={(e) => setLicenseKeyInput(e.target.value)}
                    disabled={activationStatus === 'validating'}
                    className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 text-sm font-mono text-center tracking-wider focus:outline-none focus:border-indigo-500 disabled:opacity-60"
                  />
                  <button
                    onClick={handleActivateLicense}
                    disabled={activationStatus === 'validating'}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition-colors disabled:opacity-60 flex items-center gap-1.5"
                  >
                    {activationStatus === 'validating' && (
                      <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    )}
                    Activer
                  </button>
                </div>

                {activationMessage && (
                  <p className={`text-xs font-medium mt-2.5 ${
                    activationStatus === 'success' ? 'text-emerald-400' :
                    activationStatus === 'error' ? 'text-rose-400' : 'text-slate-400'
                  }`}>{activationMessage}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ---------------- ONGLETS (ordinateur / tablette) ---------------- */}
        <div className="hidden sm:flex border-b border-slate-800/80 overflow-x-auto whitespace-nowrap scrollbar-hide gap-1">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const count = navCount(item.id);
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => goToTab(item.id)}
                className={`px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-2 transition-all ${
                  isActive ? 'border-indigo-500 text-white bg-slate-900/40' : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 ${item.id === 'enrolement' ? 'text-emerald-400' : item.id === 'saisie' || item.id === 'scan' ? 'text-indigo-400' : ''}`} />
                {item.label}{count !== null ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {/* ---------------- TABLEAU DE BORD ---------------- */}
        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            {parcoursGuides.actif && parcoursGuides.evaluations.length > 0 && (
              <PanneauParcours
                evaluations={parcoursGuides.evaluations}
                classe={parcoursGuides.classeVisee}
                onAction={agirParcoursGuides}
                onConfirmer={parcoursGuides.confirmer}
                onReinitialiser={parcoursGuides.reinitialiser}
              />
            )}
            <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 border border-indigo-500/20 rounded-3xl p-5 sm:p-6 relative overflow-hidden shadow-xl">
              <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                <FileSpreadsheet className="w-64 h-64" />
              </div>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
                <div>
                  <h2 className="font-extrabold text-xl sm:text-2xl text-white">Classe active : {activeClass?.nom}</h2>
                  <p className="text-slate-400 text-sm mt-1">Saisissez les notes puis générez le fichier compatible avec le portail officiel EducMaster Bénin.</p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <span className="bg-slate-800 text-slate-300 text-xs px-3 py-1.5 rounded-xl font-medium">{activeClass?.eleves.length || 0} Élèves</span>
                    <span className="bg-slate-800 text-slate-300 text-xs px-3 py-1.5 rounded-xl font-medium">Niveau {activeClass?.niveau}</span>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <button onClick={() => goToTab('scan')} className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm px-5 py-3 rounded-xl flex items-center justify-center gap-2 transition-all">
                    <Camera className="w-4 h-4" />
                    Scanner un registre
                  </button>
                  <div className="flex flex-col items-center gap-1">
                    <button onClick={exportToEducMaster} className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-sm px-5 py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-500/10">
                      <Download className="w-4 h-4" />
                      Exporter EducMaster (.xlsx)
                    </button>
                    {isTrial && (
                      <span className="text-[10px] text-slate-500">
                        Export d'essai : {user.exportUsed ? '1/1 utilisé' : '0/1'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Filtres regroupés */}
            <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Matière</h3>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                  {MATIERES_PRIMAIRE.map(m => (
                    <button
                      key={m.id} onClick={() => setActiveMatiere(m.id)}
                      className={`px-3 py-2 text-xs font-bold rounded-xl border shrink-0 transition-all ${
                        activeMatiere === m.id ? 'bg-indigo-500/10 border-indigo-500 text-indigo-400' : 'bg-slate-950 border-slate-800/80 text-slate-400 hover:text-slate-300'
                      }`}
                    >{m.label}</button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Type d'évaluation</h3>
                <select
                  value={activeEvaluation}
                  onChange={(e) => setActiveEvaluation(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 text-slate-200 text-sm font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                >
                  {EVALUATIONS.map(ev => (<option key={ev.id} value={ev.id}>{ev.label}</option>))}
                </select>
              </div>
            </div>

            {/* Rapports d'étape : ouvre le module (lecture seule des classes et des notes) */}
            <button
              onClick={() => setReportsOpen(true)}
              className="w-full text-left bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-950 border border-indigo-500/20 rounded-2xl p-4 flex items-center gap-4 hover:border-indigo-500/40 transition-colors"
            >
              <div className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 p-3 rounded-xl shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-white text-sm">Rapports d'étape</p>
                <p className="text-xs text-slate-400">Effectifs et taux de réussite calculés pour vous, prêts à présenter.</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 ml-auto shrink-0" />
            </button>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-slate-950 border border-slate-800/80 p-4 rounded-2xl flex items-center gap-3 shadow-sm">
                <div className="p-2.5 bg-indigo-500/10 rounded-xl text-indigo-400 shrink-0"><TrendingUp className="w-5 h-5" /></div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">Moyenne</p>
                  <p className="text-xl sm:text-2xl font-black text-white">{stats.moyenne} <span className="text-xs font-medium text-slate-400">/20</span></p>
                </div>
              </div>
              <div className="bg-slate-950 border border-slate-800/80 p-4 rounded-2xl flex items-center gap-3 shadow-sm">
                <div className="p-2.5 bg-emerald-500/10 rounded-xl text-emerald-400 shrink-0"><Award className="w-5 h-5" /></div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">Réussite</p>
                  <p className="text-xl sm:text-2xl font-black text-white">{stats.taux}%</p>
                </div>
              </div>
              <div className="bg-slate-950 border border-slate-800/80 p-4 rounded-2xl flex items-center gap-3 shadow-sm">
                <div className="p-2.5 bg-amber-500/10 rounded-xl text-amber-400 shrink-0"><Users className="w-5 h-5" /></div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">Saisie</p>
                  <p className="text-xl sm:text-2xl font-black text-white">{stats.saisis} <span className="text-xs font-medium text-slate-400">/ {stats.totalEleves}</span></p>
                </div>
              </div>
              <div className="bg-slate-950 border border-slate-800/80 p-4 rounded-2xl flex items-center gap-3 shadow-sm">
                <div className="p-2.5 bg-indigo-600/10 rounded-xl text-indigo-400 shrink-0"><Award className="w-5 h-5" /></div>
                <div className="overflow-hidden min-w-0">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">Premier</p>
                  <p className="text-xs sm:text-sm font-bold text-white truncate" title={stats.top}>{stats.top}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 sm:p-5 lg:col-span-2">
                <h4 className="font-bold text-white mb-4 flex items-center gap-2 text-sm sm:text-base">
                  <FileSpreadsheet className="text-indigo-400 w-5 h-5 shrink-0" />
                  <span>Notes de {MATIERES_PRIMAIRE.find(m => m.id === activeMatiere)?.label} — {EVALUATIONS.find(ev => ev.id === activeEvaluation)?.label}</span>
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-slate-300">
                    <thead className="bg-slate-900 text-slate-400 text-xs uppercase font-bold">
                      <tr>
                        <th className="px-3 py-3 rounded-l-xl hidden sm:table-cell">Matricule</th>
                        <th className="px-3 py-3">Élève</th>
                        <th className="px-3 py-3 text-center">Note</th>
                        <th className="px-3 py-3 text-center">Perf (≤{PERF_MAX})</th>
                        <th className="px-3 py-3 text-center rounded-r-xl">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {activeClass?.eleves.map(el => {
                        const noteData = notes[selectedClassId]?.[activeEvaluation]?.[activeMatiere]?.[el.id] || {};
                        const n = noteData.note;
                        const p = noteData.perf;
                        return (
                          <tr key={el.id} className="hover:bg-slate-900/40">
                            <td className="px-3 py-3 text-xs font-semibold text-slate-400 hidden sm:table-cell">{el.matricule}</td>
                            <td className="px-3 py-3 font-semibold text-white">{el.nom} {el.prenoms}</td>
                            <td className="px-3 py-3 text-center font-black">
                              {n !== undefined ? (<span className={n >= 10 ? 'text-emerald-400' : 'text-rose-400'}>{n}</span>) : (<span className="text-slate-600">-</span>)}
                            </td>
                            <td className="px-3 py-3 text-center">
                              {p !== undefined ? <span className="text-indigo-300">{p}</span> : <span className="text-slate-600">-</span>}
                            </td>
                            <td className="px-3 py-3 text-center">
                              {n !== undefined ? (
                                n >= 10 ? (<span className="bg-emerald-500/10 text-emerald-400 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase">Moyen</span>)
                                  : (<span className="bg-rose-500/10 text-rose-400 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase">Faible</span>)
                              ) : (<span className="text-xs text-slate-500 italic">Non saisi</span>)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 sm:p-5">
                <button
                  onClick={() => setShowDiag(v => !v)}
                  className="w-full flex items-center justify-between lg:cursor-default"
                >
                  <span className="font-bold text-white flex items-center gap-2 text-sm sm:text-base">
                    <AlertTriangle className="text-amber-500 w-5 h-5" />
                    Diagnostics
                  </span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform lg:hidden ${showDiag ? 'rotate-180' : ''}`} />
                </button>

                <div className={`${showDiag ? 'block' : 'hidden'} lg:block mt-3 space-y-4`}>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Performance pour <strong className="text-indigo-300">{MATIERES_PRIMAIRE.find(m => m.id === activeMatiere)?.label}</strong> — <strong className="text-indigo-300">{EVALUATIONS.find(ev => ev.id === activeEvaluation)?.label}</strong>.
                  </p>
                  <div className="space-y-3">
                    <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Premier de Classe</p>
                      <p className="text-sm font-extrabold text-indigo-400 mt-1">{stats.top}</p>
                    </div>
                    <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Dernier de Classe</p>
                      <p className="text-sm font-extrabold text-rose-400 mt-1">{stats.flop}</p>
                    </div>
                  </div>
                  <div className="bg-indigo-950/20 border border-indigo-500/10 p-3 rounded-xl text-center">
                    <p className="text-[10px] text-slate-400">Rappel EducMaster</p>
                    <p className="text-[11px] font-semibold text-slate-300 mt-1">L'importation de notes requiert impérativement les deux notes (Note obtenue + Perfectionnement) pour chaque élève.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ---------------- SAISIE EXPRESS ---------------- */}
        {activeTab === 'saisie' && activeClass?.eleves.length > 0 && (
          <div className="max-w-xl mx-auto w-full space-y-5">
            <div className="flex items-center justify-between">
              <button onClick={() => setActiveTab('dashboard')} className="text-slate-400 hover:text-white flex items-center gap-1.5 text-sm font-medium">
                <ArrowLeft className="w-4 h-4" />
                Retour
              </button>
              <span className="text-xs text-slate-400 font-semibold bg-slate-950 border border-slate-800 px-3 py-1 rounded-full">
                {currentSaisieIndex + 1} / {activeClass.eleves.length} élèves
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-950 border border-slate-800/80 p-2.5 rounded-2xl">
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 px-1">Matière de saisie</label>
                <select
                  value={activeMatiere}
                  onChange={(e) => { setActiveMatiere(e.target.value); setCurrentSaisieIndex(0); }}
                  className="w-full bg-slate-900 border border-slate-800 text-slate-200 text-sm font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                >
                  {MATIERES_PRIMAIRE.map(m => (<option key={m.id} value={m.id}>{m.label}</option>))}
                </select>
              </div>

              <div className="bg-slate-950 border border-indigo-500/30 p-2.5 rounded-2xl">
                <label className="block text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-1.5 px-1">Type d'évaluation *</label>
                <select
                  value={activeEvaluation}
                  onChange={(e) => { setActiveEvaluation(e.target.value); setCurrentSaisieIndex(0); }}
                  className="w-full bg-slate-900 border border-indigo-500/50 text-slate-200 text-sm font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                >
                  {EVALUATIONS.map(ev => (<option key={ev.id} value={ev.id}>{ev.label}</option>))}
                </select>
              </div>
            </div>

            <div className="bg-gradient-to-tr from-slate-950 to-slate-900 border border-slate-800/80 rounded-3xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 -mr-6 -mt-6 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl" />
              <div className="text-center space-y-1 mb-5">
                <span className="text-xs font-semibold text-slate-500 tracking-wider uppercase bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
                  Matricule : {activeEleve?.matricule || '-'}
                </span>
                <h3 className="text-2xl font-black text-white pt-2">{activeEleve?.nom}</h3>
                <p className="text-indigo-400 text-sm font-semibold">{activeEleve?.prenoms}</p>
              </div>

              <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 mb-5 space-y-3 text-center">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Contrôle de saisie vocale IA</span>
                  {isListening && <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />}
                </div>
                <div className="flex items-center justify-center gap-4">
                  <button
                    onClick={toggleListening}
                    className={`p-4 rounded-full shadow-lg transition-all ${
                      isListening ? 'bg-rose-600 text-white animate-pulse shadow-rose-900/20' : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-900/20'
                    }`}
                  >
                    {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                  </button>
                </div>
                <p className="text-xs font-semibold text-slate-300">{voiceStatus}</p>
              </div>

              {/* Interrupteur note totale */}
              <button
                type="button"
                onClick={() => setSaisieTotalMode(v => !v)}
                className={`w-full flex items-center justify-between rounded-2xl border px-4 py-3 mb-4 text-left transition-colors ${
                  saisieTotalMode ? 'bg-indigo-500/10 border-indigo-500/50' : 'bg-slate-900/60 border-slate-800'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Wand2 className="w-4 h-4 text-amber-400" />
                  Saisir la note totale (auto-ventilation)
                </span>
                <span className={`w-10 h-5 rounded-full relative transition-colors shrink-0 ${saisieTotalMode ? 'bg-indigo-600' : 'bg-slate-700'}`}>
                  <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${saisieTotalMode ? 'left-5' : 'left-0.5'}`} />
                </span>
              </button>

              {saisieTotalMode ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider text-center">Note totale</label>
                    <input
                      type="number" step="0.25" min="0" max="20" placeholder="Total /20"
                      value={tempNote} onChange={(e) => setTempNote(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-4 text-center text-xl font-black text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2.5 text-center text-xs text-slate-300 min-h-[2.5rem] flex items-center justify-center">
                    {saisieSplitPreview ? (
                      <span>
                        → Note <strong className="text-white">{saisieSplitPreview.note}</strong> + Perf <strong className="text-indigo-300">{saisieSplitPreview.perf}</strong>
                        {saisieSplitPreview.perf === 0 && saisieSplitPreview.note < PERF_MIN_NOTE && (
                          <span className="block text-[10px] text-slate-500 mt-0.5">Sous {PERF_MIN_NOTE}/20 : pas de perfectionnement.</span>
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-500">Saisissez le total : il sera ventilé automatiquement.</span>
                    )}
                  </div>
                  {renderVentilationSelect()}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider text-center">Note Obtenue</label>
                    <input
                      type="number" step="0.25" min="0" max="20" placeholder="Note /20"
                      value={tempNote}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTempNote(v);
                        const nv = parseFloat(v);
                        if (v !== '' && !isNaN(nv) && nv < PERF_MIN_NOTE) setTempPerf('0');
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-4 text-center text-xl font-black text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider text-center">Perfectionnement (si note ≥ {PERF_MIN_NOTE})</label>
                    <input
                      type="number" step="0.25" min="0" max={PERF_MAX} placeholder={noteBelowThreshold ? `0 (note < ${PERF_MIN_NOTE})` : `≤ ${PERF_MAX}`}
                      value={noteBelowThreshold ? '0' : tempPerf} onChange={(e) => setTempPerf(e.target.value)}
                      disabled={noteBelowThreshold}
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-4 text-center text-xl font-black text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 mt-6 pt-2">
                <button
                  onClick={handlePrev} disabled={currentSaisieIndex === 0}
                  className="flex-1 bg-slate-900 hover:bg-slate-800 text-slate-300 text-sm font-semibold py-3.5 rounded-xl border border-slate-800 disabled:opacity-40 transition-colors"
                >Précédent</button>
                <button
                  onClick={handleSaveCurrentAndNext}
                  className="flex-[2] bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold py-3.5 px-4 rounded-xl shadow-lg shadow-indigo-900/30 flex items-center justify-center gap-1.5 transition-colors"
                >Enregistrer & Suivant<ChevronRight className="w-4 h-4" /></button>
              </div>
            </div>

            <p className="text-center text-[10px] text-slate-500">
              Matière : <strong className="text-slate-400">{MATIERES_PRIMAIRE.find(m => m.id === activeMatiere)?.label}</strong> — Évaluation : <strong className="text-indigo-400">{EVALUATIONS.find(ev => ev.id === activeEvaluation)?.label}</strong>
            </p>
          </div>
        )}

        {/* ---------------- SCANNER IA (REGISTRE) ---------------- */}
        {activeTab === 'scan' && (
          <div className="max-w-2xl mx-auto w-full space-y-5">
            <div className="flex items-center justify-between">
              <button onClick={() => setActiveTab('dashboard')} className="text-slate-400 hover:text-white flex items-center gap-1.5 text-sm font-medium">
                <ArrowLeft className="w-4 h-4" />
                Retour
              </button>
            </div>

            <div className="bg-gradient-to-tr from-slate-950 to-slate-900 border border-slate-800/80 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
              <div className="text-center space-y-1">
                <div className="inline-flex bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 p-3 rounded-2xl mb-1">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-black text-white">Scanner IA de registre de notes</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Photographiez la <strong className="text-slate-300">page de garde</strong> (numéros et noms) puis les <strong className="text-slate-300">pages de notes</strong> (numéros et notes) : jusqu'à {MAX_SCAN_FILES} images, analysées en même temps. Chaque note est rattachée à son élève par le numéro d'ordre.
                </p>
              </div>

              {/* Mode */}
              <div className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-2xl border border-slate-800">
                <button
                  onClick={() => setScanMode('single')}
                  disabled={scanStatus === 'review' || scanStatus === 'analyzing'}
                  className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
                    scanMode === 'single' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Une matière
                </button>
                <button
                  onClick={() => setScanMode('all')}
                  disabled={scanStatus === 'review' || scanStatus === 'analyzing'}
                  className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
                    scanMode === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  Toutes les matières
                </button>
              </div>

              {/* Réglages */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {scanMode === 'single' && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 px-1">Matière concernée</label>
                    <select
                      value={scanMatiere} onChange={(e) => setScanMatiere(e.target.value)}
                      disabled={scanStatus === 'review' || scanStatus === 'analyzing'}
                      className="w-full bg-slate-900 border border-slate-800 text-slate-200 text-sm font-bold rounded-xl px-3 py-2.5 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                    >
                      {MATIERES_PRIMAIRE.map(m => (<option key={m.id} value={m.id}>{m.label}</option>))}
                    </select>
                  </div>
                )}
                <div className={scanMode === 'all' ? 'sm:col-span-2' : ''}>
                  <label className="block text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-1.5 px-1">Type d'évaluation *</label>
                  <select
                    value={scanEvaluation} onChange={(e) => setScanEvaluation(e.target.value)}
                    disabled={scanStatus === 'review' || scanStatus === 'analyzing'}
                    className="w-full bg-slate-900 border border-indigo-500/50 text-slate-200 text-sm font-bold rounded-xl px-3 py-2.5 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    {EVALUATIONS.map(ev => (<option key={ev.id} value={ev.id}>{ev.label}</option>))}
                  </select>
                </div>
              </div>

              {scanMode === 'all' && (
                <p className="text-[11px] text-slate-400 bg-indigo-950/20 border border-indigo-500/10 rounded-xl px-3 py-2">
                  Les matières présentes sur chaque page sont détectées automatiquement d'après les en-têtes de colonnes ; chaque note est placée dans la bonne matière pour l'élève correspondant.
                </p>
              )}

              {scanStatus !== 'review' && renderVentilationSelect()}

              {scanStatus !== 'review' && (
                <label className="flex items-start gap-2 text-[11px] text-slate-400 bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox" checked={scanUseRosterOrder}
                    onChange={(e) => setScanUseRosterOrder(e.target.checked)}
                    disabled={scanStatus === 'analyzing'}
                    className="mt-0.5 w-4 h-4 accent-indigo-500 shrink-0"
                  />
                  <span>
                    Pas de page de garde ? Mes numéros suivent l'ordre de la liste de ma classe (n°1 = 1er élève). À cocher seulement si l'ordre est identique.
                  </span>
                </label>
              )}

              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleScanFilesSelected} className="hidden" />
              <input ref={galleryInputRef} type="file" accept="image/*" multiple onChange={handleScanFilesSelected} className="hidden" />

              {scanStatus !== 'review' && (
                <>
                  {scanFiles.length < MAX_SCAN_FILES && scanStatus !== 'analyzing' && (
                    <div className="grid grid-cols-2 gap-3">
                      <button onClick={() => cameraInputRef.current?.click()} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm py-4 rounded-2xl flex flex-col items-center justify-center gap-2 transition-colors">
                        <Camera className="w-6 h-6" />
                        Prendre une photo
                      </button>
                      <button onClick={() => galleryInputRef.current?.click()} className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm py-4 rounded-2xl flex flex-col items-center justify-center gap-2 transition-colors">
                        <ImageIcon className="w-6 h-6" />
                        Choisir (jusqu'à {MAX_SCAN_FILES})
                      </button>
                    </div>
                  )}

                  {scanFiles.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>{scanFiles.length}/{MAX_SCAN_FILES} image(s) — indiquez le rôle de chaque page si l'auto-détection se trompe</span>
                        {scanStatus !== 'analyzing' && (
                          <button onClick={resetScan} className="flex items-center gap-1 text-slate-400 hover:text-white shrink-0 ml-2">
                            <RotateCcw className="w-3.5 h-3.5" />
                            Tout effacer
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {scanFiles.map(f => (
                          <div key={f.id} className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950">
                            {f.previewUrl ? (
                              <img src={f.previewUrl} alt={f.name} className="w-full h-28 object-cover" />
                            ) : (
                              <div className="w-full h-28 flex items-center justify-center text-slate-600"><ImageIcon className="w-8 h-8" /></div>
                            )}
                            {scanStatus !== 'analyzing' && (
                              <button
                                onClick={() => removeScanFile(f.id)}
                                className="absolute top-1.5 right-1.5 bg-slate-950/80 hover:bg-rose-600 text-white p-1 rounded-full transition-colors"
                                title="Retirer cette image"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <div className={`px-2 py-1.5 text-[10px] font-semibold flex items-center gap-1.5 ${
                              f.status === 'done' && f.empty ? 'bg-amber-950/70 text-amber-300'
                                : f.status === 'done' ? 'bg-emerald-950/70 text-emerald-300'
                                : f.status === 'error' ? 'bg-rose-950/70 text-rose-300'
                                : f.status === 'processing' ? 'bg-indigo-950/70 text-indigo-300'
                                : 'bg-slate-900 text-slate-400'
                            }`}>
                              {f.status === 'processing' && <span className="w-3 h-3 border-2 border-indigo-300/40 border-t-indigo-300 rounded-full animate-spin shrink-0" />}
                              <span className="truncate">
                                {f.status === 'pending' ? 'En attente' : f.status === 'processing' ? 'Analyse…' : (f.message || (f.status === 'done' ? 'Terminé' : 'Erreur'))}
                              </span>
                            </div>
                            <div className="px-2 pb-2 pt-1 bg-slate-950">
                              <select
                                value={f.role}
                                onChange={(e) => setScanFileRole(f.id, e.target.value)}
                                disabled={scanStatus === 'analyzing' || !f.base64}
                                className="w-full bg-slate-900 border border-slate-800 text-slate-300 text-[10px] font-semibold rounded-lg px-1.5 py-1 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                              >
                                {SCAN_ROLES.map(r => (<option key={r.id} value={r.id}>{r.label}</option>))}
                              </select>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {scanStatus === 'error' && (
                    <div className="bg-rose-950/40 border border-rose-800/60 rounded-xl p-3 text-xs text-rose-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {scanErrorMsg}
                    </div>
                  )}

                  {scanFiles.some(f => f.base64) && (
                    <button
                      onClick={handleAnalyzeScan}
                      disabled={scanStatus === 'analyzing'}
                      className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white text-sm font-bold py-3.5 px-6 rounded-xl shadow-lg shadow-indigo-900/30 flex items-center justify-center gap-2 disabled:opacity-60 transition-all"
                    >
                      {scanStatus === 'analyzing' ? (
                        <>
                          <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                          Analyse en cours...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          Analyser {scanFiles.filter(f => f.base64).length} image(s) avec l'IA
                        </>
                      )}
                    </button>
                  )}

                  {scanStatus === 'analyzing' && scanProgressMsg && (
                    <p className="text-center text-xs text-slate-400 italic">{scanProgressMsg}</p>
                  )}
                </>
              )}

              {/* RÉVISION DES RÉSULTATS */}
              {scanStatus === 'review' && (
                <div className="space-y-4">
                  <div className="bg-indigo-950/20 border border-indigo-500/10 rounded-xl p-3 text-xs text-slate-300 space-y-1.5">
                    <p><strong className="text-white">{scanDetectedCount}</strong> note(s) rattachée(s) aux élèves. Vérifiez avant d'enregistrer ; décochez ou corrigez si besoin.</p>

                    {scanReport && scanReport.refRead > 0 && (
                      <p className="text-slate-400">
                        Page de garde : {scanReport.refRead} numéro(s) lu(s), {scanReport.refMatched} rapproché(s) de votre liste de classe.
                      </p>
                    )}
                    {scanReport?.usedRosterOrder && (
                      <p className="text-amber-300">
                        Sans page de garde : les numéros ont été associés à l'ordre de votre liste de classe (n°1 = 1er élève). Contrôlez les noms ci-dessous.
                      </p>
                    )}
                    {scanReport?.missingReferentiel && (
                      <p className="text-amber-300">
                        Aucune page de garde (noms) détectée : les notes n'ont pas pu être rattachées. Ajoutez la page des noms, ou cochez « mes numéros suivent l'ordre de la classe », puis relancez.
                      </p>
                    )}
                    {scanReport && scanReport.refUnmatched.length > 0 && (
                      <p className="text-amber-300">
                        Noms du registre introuvables (ou ambigus) dans votre liste de classe : {listPreview(scanReport.refUnmatched)}.
                      </p>
                    )}
                    {scanReport && scanReport.unmatchedNumbers.length > 0 && (
                      <p className="text-amber-300">
                        Notes non rattachées (numéros sans élève) : {listPreview(scanReport.unmatchedNumbers.map(String), 15)}.
                      </p>
                    )}
                    {scanReport && scanReport.perfClearedCount > 0 && (
                      <p className="text-amber-300">
                        {scanReport.perfClearedCount} perfectionnement(s) ramené(s) à 0 : la note obtenue est inférieure à {PERF_MIN_NOTE}/20.
                      </p>
                    )}
                    {scanReport && scanReport.unknownColumns.length > 0 && (
                      <p className="text-amber-300">
                        Colonnes non reconnues (ignorées) : {listPreview(scanReport.unknownColumns)}.
                      </p>
                    )}
                    <p className="text-slate-400 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      Les notes marquées ont été ventilées automatiquement depuis la note totale (composition + performance ≤ {PERF_MAX}).
                    </p>
                  </div>

                  {scanVisibleMatieres.length === 0 ? (
                    <div className="text-center py-8 border border-dashed border-slate-800 rounded-xl text-xs text-slate-400">
                      Aucune note n'a pu être rattachée à un élève. Vérifiez les messages ci-dessus, la netteté des photos et le rôle de chaque page.
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                        {scanVisibleMatieres.map(m => {
                          const count = scanResults.filter(r => r.cells[m.id]?.note !== '').length;
                          return (
                            <button
                              key={m.id}
                              onClick={() => setScanReviewMatiere(m.id)}
                              className={`px-3 py-2 text-xs font-bold rounded-xl border shrink-0 transition-all flex items-center gap-1.5 ${
                                activeReviewMatiere === m.id ? 'bg-indigo-500/10 border-indigo-500 text-indigo-400' : 'bg-slate-950 border-slate-800/80 text-slate-400 hover:text-slate-300'
                              }`}
                            >
                              {m.short}
                              <span className="bg-slate-800 text-slate-300 text-[10px] px-1.5 py-0.5 rounded-full">{count}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-slate-800">
                        <table className="w-full text-left text-xs text-slate-300">
                          <thead className="bg-slate-900 text-slate-400 uppercase font-bold">
                            <tr>
                              <th className="px-3 py-2">✓</th>
                              <th className="px-3 py-2">Élève</th>
                              <th className="px-3 py-2 text-center">Note</th>
                              <th className="px-3 py-2 text-center">Perf</th>
                              <th className="px-3 py-2 text-center">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/50">
                            {scanResults.map(r => {
                              const cell = r.cells[activeReviewMatiere];
                              if (!cell) return null;
                              const total = cell.note !== '' ? round2((parseFloat(cell.note) || 0) + (parseFloat(cell.perf) || 0)) : '-';
                              return (
                                <tr key={r.studentId} className={cell.include ? '' : 'opacity-50'}>
                                  <td className="px-3 py-2">
                                    <input
                                      type="checkbox" checked={cell.include}
                                      onChange={(e) => updateScanCell(r.studentId, activeReviewMatiere, { include: e.target.checked })}
                                      className="w-4 h-4 accent-indigo-500"
                                    />
                                  </td>
                                  <td className="px-3 py-2 font-semibold text-white whitespace-normal">
                                    {r.nom}
                                    {cell.ventilated && (
                                      <span title="Ventilée automatiquement depuis la note totale" className="inline-block ml-1.5 align-middle">
                                        <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-center">
                                    <input
                                      type="number" min="0" max="20" step="0.25" value={cell.note}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        const nv = parseFloat(v);
                                        updateScanCell(r.studentId, activeReviewMatiere, {
                                          note: v, ventilated: false, perfCleared: false, include: v !== '',
                                          ...(v !== '' && !isNaN(nv) && nv < PERF_MIN_NOTE ? { perf: '0' } : {})
                                        });
                                      }}
                                      className="w-16 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-center text-white focus:outline-none focus:border-indigo-500"
                                    />
                                  </td>
                                  <td className="px-3 py-2 text-center">
                                    <input
                                      type="number" min="0" max={PERF_MAX} step="0.25" value={cell.perf}
                                      disabled={cell.note !== '' && parseFloat(cell.note) < PERF_MIN_NOTE}
                                      onChange={(e) => updateScanCell(r.studentId, activeReviewMatiere, { perf: e.target.value, ventilated: false })}
                                      className="w-16 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-center text-indigo-300 focus:outline-none focus:border-indigo-500"
                                    />
                                  </td>
                                  <td className="px-3 py-2 text-center font-bold text-slate-200">{total}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  <div className="space-y-2">
                    <button onClick={handleApplyScanResults} className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-sm py-3 px-4 rounded-xl shadow-lg shadow-emerald-500/10 hover:opacity-95 transition-all">
                      Enregistrer les notes cochées
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={backToScanFiles} className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold py-2.5 rounded-xl transition-colors">
                        Modifier les images
                      </button>
                      <button onClick={resetScan} className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold py-2.5 rounded-xl transition-colors">
                        Annuler
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ---------------- LISTE DES ÉLÈVES ---------------- */}
        {activeTab === 'eleves' && (
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-violet-950 via-slate-900 to-slate-950 border border-violet-500/20 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="bg-violet-500/10 border border-violet-500/20 text-violet-400 p-3 rounded-2xl shrink-0">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-white text-sm sm:text-md">Importation Rapide EducMaster</h4>
                  <p className="text-xs text-slate-400 mt-0.5 max-w-md">Importez directement le canevas EducMaster (.csv, .txt, .xlsx ou .xls) prérempli avec la liste de vos élèves — sans ressaisie manuelle.</p>
                </div>
              </div>
              <input
                ref={importFileInputRef} type="file"
                accept=".csv,.txt,.xlsx,.xls,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={handleImportEducMasterFile} className="hidden"
              />
              <button
                onClick={() => importFileInputRef.current?.click()}
                className="bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm px-5 py-3 rounded-xl flex items-center justify-center gap-2 shrink-0 shadow-lg shadow-violet-900/30 transition-colors"
              >
                <Upload className="w-4 h-4" />
                Importer le fichier EducMaster
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4 h-fit">
                <h4 className="font-bold text-white text-md flex items-center gap-2">
                  <Plus className="text-indigo-400" />
                  Ajouter un élève
                </h4>
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Nom de famille</label>
                    <input
                      type="text" required placeholder="Saisissez en majuscules"
                      value={newStudentNom} onChange={(e) => setNewStudentNom(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Prénoms</label>
                    <input
                      type="text" required placeholder="Saisissez les prénoms"
                      value={newStudentPrenoms} onChange={(e) => setNewStudentPrenoms(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Numéro Matricule (EducMaster - Optionnel)</label>
                    <input
                      type="text" placeholder="Automatique si vide"
                      value={newStudentMatricule} onChange={(e) => setNewStudentMatricule(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="button" onClick={handleAddStudent}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-md shadow-indigo-900/30"
                  >
                    <Plus className="w-4 h-4" />
                    Ajouter à la classe
                  </button>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 md:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-bold text-white text-md flex items-center gap-2">
                    <Users className="text-indigo-400 w-5 h-5" />
                    Élèves inscrits ({activeClass?.eleves.length || 0})
                  </h4>
                  <span className="text-xs text-slate-500">Niveau : {activeClass?.niveau}</span>
                </div>

                {activeClass?.eleves.length === 0 ? (
                  <div className="text-center py-12 space-y-2 border border-dashed border-slate-800 rounded-xl">
                    <p className="text-sm text-slate-400 font-medium">Aucun élève inscrit dans cette classe.</p>
                    <p className="text-xs text-slate-600">Saisissez vos élèves un par un via le formulaire, ou importez le fichier EducMaster ci-dessus.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-slate-300">
                      <thead className="bg-slate-900 text-slate-400 text-xs uppercase font-bold">
                        <tr>
                          <th className="px-4 py-3 rounded-l-xl hidden sm:table-cell">Matricule</th>
                          <th className="px-4 py-3">Nom complet</th>
                          <th className="px-4 py-3 text-right rounded-r-xl">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/40">
                        {activeClass?.eleves.map(el => (
                          <tr key={el.id} className="hover:bg-slate-900/30">
                            <td className="px-4 py-3 text-xs font-semibold text-slate-500 hidden sm:table-cell">{el.matricule}</td>
                            <td className="px-4 py-3 font-semibold text-white">{el.nom} {el.prenoms}</td>
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => handleDeleteStudent(el.id)}
                                className="p-1.5 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg hover:bg-rose-500/20 transition-colors"
                                title="Retirer cet élève"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ---------------- ENRÔLEMENT ---------------- */}
        {activeTab === 'enrolement' && (
          <div className="max-w-3xl mx-auto w-full space-y-5">
            <div className="bg-gradient-to-tr from-emerald-950 to-slate-900 border border-emerald-500/20 rounded-3xl p-6 shadow-xl space-y-2 text-center">
              <div className="inline-flex bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 p-3 rounded-2xl mb-1">
                <Plus className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-black text-white">Enrôler Vos Élèves</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">Inscrivez de nouveaux élèves au format exact attendu par EducMaster pour l'enrôlement (le matricule sera généré par EducMaster après validation).</p>
            </div>

            {/* Scanner repliable */}
            <div className="bg-slate-950 border border-slate-800/80 rounded-3xl p-5 space-y-4">
              <button onClick={() => setEnrolScanOpen(o => !o)} className="w-full flex items-center justify-between">
                <span className="font-bold text-white text-sm flex items-center gap-2">
                  <Camera className="text-indigo-400 w-4 h-4" />
                  Scanner une fiche d'enrôlement
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${enrolScanOpen ? 'rotate-180' : ''}`} />
              </button>

              {enrolScanOpen && (
                <div className="space-y-4">
                  <input ref={enrolCameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleEnrolScanFileSelected} className="hidden" />
                  <input ref={enrolGalleryInputRef} type="file" accept="image/*" onChange={handleEnrolScanFileSelected} className="hidden" />

                  {!enrolScanImage && (
                    <div className="grid grid-cols-2 gap-3">
                      <button onClick={() => enrolCameraInputRef.current?.click()} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm py-3.5 rounded-2xl flex flex-col items-center justify-center gap-2 transition-colors">
                        <Camera className="w-5 h-5" />
                        Prendre une photo
                      </button>
                      <button onClick={() => enrolGalleryInputRef.current?.click()} className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm py-3.5 rounded-2xl flex flex-col items-center justify-center gap-2 transition-colors">
                        <ImageIcon className="w-5 h-5" />
                        Choisir un fichier
                      </button>
                    </div>
                  )}

                  {enrolScanImage && enrolScanStatus !== 'review' && (
                    <div className="space-y-3">
                      <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
                        <img src={enrolScanImage.previewUrl} alt="Fiche d'enrôlement à analyser" className="w-full max-h-72 object-contain" />
                      </div>
                      {enrolScanStatus === 'error' && (
                        <div className="bg-rose-950/40 border border-rose-800/60 rounded-xl p-3 text-xs text-rose-300 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          {enrolScanErrorMsg}
                        </div>
                      )}
                      <div className="flex gap-3">
                        <button onClick={resetEnrolScan} disabled={enrolScanStatus === 'analyzing'} className="flex-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-sm font-semibold py-3 rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors">
                          <RotateCcw className="w-4 h-4" />
                          Changer de photo
                        </button>
                        <button onClick={handleAnalyzeEnrolScan} disabled={enrolScanStatus === 'analyzing'} className="flex-[2] bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white text-sm font-bold py-3 px-4 rounded-xl shadow-lg shadow-indigo-900/30 flex items-center justify-center gap-2 disabled:opacity-60 transition-all">
                          {enrolScanStatus === 'analyzing' ? (
                            <>
                              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                              Analyse en cours...
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-4 h-4" />
                              Analyser avec l'IA
                            </>
                          )}
                        </button>
                      </div>
                      {enrolScanStatus === 'analyzing' && enrolScanProgressMsg && (
                        <p className="text-center text-xs text-slate-400 italic">{enrolScanProgressMsg}</p>
                      )}
                    </div>
                  )}

                  {enrolScanStatus === 'review' && (
                    <div className="space-y-3">
                      <div className="bg-indigo-950/20 border border-indigo-500/10 rounded-xl p-3 text-xs text-slate-300">
                        Vérifiez les informations détectées avant de les ajouter à la liste.
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-slate-800">
                        <table className="w-full text-left text-xs text-slate-300">
                          <thead className="bg-slate-900 text-slate-400 uppercase font-bold">
                            <tr>
                              <th className="px-2 py-2">✓</th>
                              <th className="px-2 py-2">Nom</th>
                              <th className="px-2 py-2">Prénoms</th>
                              <th className="px-2 py-2">Sexe</th>
                              <th className="px-2 py-2">Naissance</th>
                              <th className="px-2 py-2">Lieu</th>
                              <th className="px-2 py-2">Téléphone</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/50">
                            {enrolScanResults.map(r => (
                              <tr key={r.tempId} className={r.include ? '' : 'opacity-50'}>
                                <td className="px-2 py-2">
                                  <input type="checkbox" checked={r.include} onChange={(e) => updateEnrolScanResultField(r.tempId, 'include', e.target.checked)} className="w-4 h-4 accent-indigo-500" />
                                </td>
                                <td className="px-2 py-2">
                                  <input value={r.nom} onChange={(e) => updateEnrolScanResultField(r.tempId, 'nom', e.target.value.toUpperCase())} className="w-20 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-white" />
                                </td>
                                <td className="px-2 py-2">
                                  <input value={r.prenoms} onChange={(e) => updateEnrolScanResultField(r.tempId, 'prenoms', e.target.value)} className="w-24 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-white" />
                                </td>
                                <td className="px-2 py-2">
                                  <select value={r.sexe} onChange={(e) => updateEnrolScanResultField(r.tempId, 'sexe', e.target.value)} className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-white">
                                    <option value="M">M</option>
                                    <option value="F">F</option>
                                  </select>
                                </td>
                                <td className="px-2 py-2">
                                  <input value={r.dateNaissance} onChange={(e) => updateEnrolScanResultField(r.tempId, 'dateNaissance', e.target.value)} placeholder="JJ/MM/AAAA" className="w-24 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-white" />
                                </td>
                                <td className="px-2 py-2">
                                  <input value={r.lieuNaissance} onChange={(e) => updateEnrolScanResultField(r.tempId, 'lieuNaissance', e.target.value)} className="w-24 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-white" />
                                </td>
                                <td className="px-2 py-2">
                                  <input value={r.telephone} onChange={(e) => updateEnrolScanResultField(r.tempId, 'telephone', e.target.value)} className="w-24 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-white" />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex gap-3">
                        <button onClick={resetEnrolScan} className="flex-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-sm font-semibold py-3 rounded-xl transition-colors">Annuler</button>
                        <button onClick={handleApplyEnrolScanResults} className="flex-[2] bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-sm py-3 px-4 rounded-xl shadow-lg shadow-emerald-500/10 hover:opacity-95 transition-all">Ajouter les élèves cochés</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="bg-slate-950 border border-slate-800/80 rounded-3xl p-5 space-y-4">
              <h4 className="font-bold text-white text-sm flex items-center gap-2">
                <Mic className="text-indigo-400 w-4 h-4" />
                Ajouter un élève manuellement (avec dictée vocale)
              </h4>

              {enrolVoiceStatus && (
                <p className="text-xs text-indigo-300 bg-indigo-950/20 border border-indigo-500/10 rounded-xl px-3 py-2">{enrolVoiceStatus}</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Nom</label>
                  <div className="flex gap-1.5">
                    <input type="text" value={enrolNom} onChange={(e) => setEnrolNom(e.target.value)} placeholder="Nom de famille" className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-indigo-500" />
                    <button onClick={() => handleEnrolVoiceField('nom')} className={`p-2 rounded-xl transition-colors ${enrolIsListening && enrolVoiceField === 'nom' ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-800 hover:bg-slate-700 text-indigo-400'}`}>
                      <Mic className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Prénom(s)</label>
                  <div className="flex gap-1.5">
                    <input type="text" value={enrolPrenoms} onChange={(e) => setEnrolPrenoms(e.target.value)} placeholder="Prénom(s)" className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-indigo-500" />
                    <button onClick={() => handleEnrolVoiceField('prenoms')} className={`p-2 rounded-xl transition-colors ${enrolIsListening && enrolVoiceField === 'prenoms' ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-800 hover:bg-slate-700 text-indigo-400'}`}>
                      <Mic className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Sexe</label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setEnrolSexe('M')} className={`flex-1 py-2 rounded-xl text-sm font-bold transition-colors ${enrolSexe === 'M' ? 'bg-indigo-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-400'}`}>M</button>
                    <button type="button" onClick={() => setEnrolSexe('F')} className={`flex-1 py-2 rounded-xl text-sm font-bold transition-colors ${enrolSexe === 'F' ? 'bg-indigo-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-400'}`}>F</button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Nationalité</label>
                  <input type="text" value={enrolNationalite} onChange={(e) => setEnrolNationalite(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-indigo-500" />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Date de naissance</label>
                  <input
                    type="text"
                    value={enrolDateNaissance}
                    onChange={(e) => setEnrolDateNaissance(e.target.value)}
                    placeholder="JJ/MM/AAAA"
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Lieu de naissance</label>
                  <div className="flex gap-1.5">
                    <input type="text" value={enrolLieuNaissance} onChange={(e) => setEnrolLieuNaissance(e.target.value)} placeholder="Ville / village" className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-indigo-500" />
                    <button onClick={() => handleEnrolVoiceField('lieuNaissance')} className={`p-2 rounded-xl transition-colors ${enrolIsListening && enrolVoiceField === 'lieuNaissance' ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-800 hover:bg-slate-700 text-indigo-400'}`}>
                      <Mic className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Téléphone des parents</label>
                  <div className="flex gap-1.5">
                    <input type="tel" value={enrolTelephone} onChange={(e) => setEnrolTelephone(e.target.value.replace(/\D/g, ''))} placeholder="Ex : 97000000" className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-indigo-500" />
                    <button onClick={() => handleEnrolVoiceField('telephone')} className={`p-2 rounded-xl transition-colors ${enrolIsListening && enrolVoiceField === 'telephone' ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-800 hover:bg-slate-700 text-indigo-400'}`}>
                      <Mic className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <button onClick={handleAddEnrolement} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm py-3 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-md shadow-indigo-900/30">
                <Plus className="w-4 h-4" />
                Ajouter à la liste d'enrôlement
              </button>
            </div>

            <div className="bg-slate-950 border border-slate-800/80 rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-white text-sm flex items-center gap-2">
                  <Users className="text-indigo-400 w-4 h-4" />
                  À enrôler ({enrolements.length})
                </h4>
                <button onClick={exportEnrolementsToEducMaster} className="bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-lg shadow-emerald-500/10 hover:opacity-95 transition-all">
                  <Download className="w-3.5 h-3.5" />
                  Exporter (.xlsx)
                </button>
              </div>

              {enrolements.length === 0 ? (
                <div className="text-center py-10 space-y-1 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-sm text-slate-400 font-medium">Aucun élève dans la liste d'enrôlement.</p>
                  <p className="text-xs text-slate-600">Ajoutez-en via le formulaire ci-dessus ou le scanner IA.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead className="bg-slate-900 text-slate-400 uppercase font-bold">
                      <tr>
                        <th className="px-3 py-2">Nom</th>
                        <th className="px-3 py-2">Prénoms</th>
                        <th className="px-3 py-2">Sexe</th>
                        <th className="px-3 py-2">Naissance</th>
                        <th className="px-3 py-2">Lieu</th>
                        <th className="px-3 py-2">Téléphone</th>
                        <th className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {enrolements.map(c => (
                        <tr key={c.id} className="hover:bg-slate-900/30">
                          <td className="px-3 py-2 font-semibold text-white">{c.nom}</td>
                          <td className="px-3 py-2">{c.prenoms}</td>
                          <td className="px-3 py-2">{c.sexe}</td>
                          <td className="px-3 py-2">{c.dateNaissance || '-'}</td>
                          <td className="px-3 py-2">{c.lieuNaissance || '-'}</td>
                          <td className="px-3 py-2">{c.telephone || '-'}</td>
                          <td className="px-3 py-2 text-right">
                            <button onClick={() => handleDeleteEnrolement(c.id)} className="p-1.5 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg hover:bg-rose-500/20 transition-colors">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ---------------- STUDIO PHOTO EDUCMASTER ---------------- */}
        {STUDIO_PHOTO_ACTIVE && studioPhotoOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950 overflow-y-auto p-4 sm:p-8">
            <div className="max-w-2xl mx-auto w-full">
              <button
                onClick={() => setStudioPhotoOpen(false)}
                className="mb-4 text-xs font-bold text-indigo-300 hover:text-indigo-200"
              >
                ← Retour à l'application
              </button>
              <StudioPhotos uid={authUser?.uid} classes={classes} notify={triggerNotif} />
            </div>
          </div>
        )}

        {/* ---------------- GAGNER 30 % (affiliation) ---------------- */}
        {AFFILIATION_ACTIVE && affiliationOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950 overflow-y-auto p-4 sm:p-8">
            <div className="max-w-2xl mx-auto w-full">
              <button
                onClick={() => setAffiliationOpen(false)}
                className="mb-4 text-xs font-bold text-indigo-300 hover:text-indigo-200"
              >
                ← Retour à l'application
              </button>
              <AffiliationPanel uid={authUser?.uid} notify={triggerNotif} />
            </div>
          </div>
        )}

        {/* ---------------- PARAMÈTRES ---------------- */}
        {activeTab === 'parametres' && (
          <div className="max-w-2xl mx-auto w-full space-y-5">
            <h3 className="font-bold text-xl text-white">Paramètres généraux</h3>

            <CloudBackupCard
              authUser={authUser}
              getEtat={() => ({ classes, notes, ventilationStrategy })}
              onRestore={restaurerDepuisLeCloud}
              notify={triggerNotif}
            />

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h4 className="font-bold text-slate-200 text-sm">Profil Enseignant</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Nom d'Enseignant</label>
                  <input
                    type="text" value={user.nom}
                    onChange={(e) => setUser(prev => ({ ...prev, nom: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 text-xs focus:outline-none focus:border-indigo-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Téléphone</label>
                  <input
                    type="tel" maxLength="10" value={user.tel}
                    onChange={(e) => setUser(prev => ({ ...prev, tel: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 text-xs focus:outline-none focus:border-indigo-500 font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h4 className="font-bold text-slate-200 text-sm">Établissement scolaire</h4>
              <p className="text-xs text-slate-400">
                Une fois verrouillé, ce nom ne peut plus être modifié sans passer par le support — cette mesure protège contre l'utilisation d'une même licence pour plusieurs écoles différentes.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={user.etablissement}
                  onChange={(e) => setUser(prev => ({ ...prev, etablissement: e.target.value }))}
                  disabled={user.etablissementVerrouille}
                  placeholder="Ex : EPP Tchankada"
                  className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 text-xs focus:outline-none focus:border-indigo-500 font-semibold disabled:opacity-60"
                />
                {!user.etablissementVerrouille ? (
                  <button
                    onClick={handleLockEtablissement}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-colors shrink-0"
                  >
                    Confirmer et verrouiller
                  </button>
                ) : (
                  <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 font-medium shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                    Verrouillé
                  </span>
                )}
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h4 className="font-bold text-slate-200 text-sm">Informations de licence</h4>
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 bg-slate-900 p-4 rounded-xl border border-slate-800">
                <div>
                  <p className="text-xs font-semibold text-slate-400">Statut actuel du compte :</p>
                  <p className="text-md font-black text-white mt-0.5">
                    {user.statut_abonnement === 'demo'
                      ? "Licence d'essai gratuite (Exportations verrouillées)"
                      : `Abonnement Premium Actif — ${user.plan} (expire le ${user.expireLe})`}
                  </p>
                </div>
                {user.statut_abonnement === 'demo' && (
                  <button onClick={() => setPaywallModal(true)} className="bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs px-4 py-2 rounded-xl shrink-0">S'abonner</button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 bg-slate-900 p-4 rounded-xl border border-slate-800">
                <div className="flex items-center gap-2.5">
                  <Library className={`w-5 h-5 ${isPremiumPlan ? 'text-amber-400' : 'text-slate-500'}`} />
                  <div>
                    <p className="text-xs font-semibold text-slate-400">Fiches pédagogiques</p>
                    <p className="text-sm font-bold text-white">{isPremiumPlan ? 'Accès VIP actif' : 'Réservé à la formule 5 Ans VIP'}</p>
                  </div>
                </div>
                <button
                  onClick={handleOpenFiches}
                  className={`text-xs font-black px-4 py-2 rounded-xl shrink-0 ${isPremiumPlan ? 'bg-amber-500 text-slate-950 hover:opacity-95' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                >{isPremiumPlan ? 'Ouvrir' : 'Débloquer'}</button>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h4 className="font-bold text-rose-400 text-sm">Zone de danger</h4>
              <p className="text-xs text-slate-400">En réinitialisant l'application, toutes vos classes enregistrées et les notes associées seront effacées de l'espace de stockage.</p>
              <button
                onClick={() => {
                  if (confirm("Voulez-vous vraiment réinitialiser l'application ? Cette action est irréversible.")) {
                    localStorage.removeItem(storageKeyFor(authUser?.uid));
                      parcoursGuides.toutReinitialiser();
                    setClasses([{ id: 'class-1', nom: 'CM2 Émeraude', niveau: 'CM2', eleves: ELEVES_INITIAL_CM2 }]);
                    setNotes({});
                    setSelectedClassId('class-1');
                    setCurrentSaisieIndex(0);
                    setVentilationStrategy('proportionnelle');
                    setUser({ nom: 'Enseignant Bénin', tel: '0197000000', statut_abonnement: 'demo', planId: null, plan: null, expireLe: null, etablissement: '', etablissementVerrouille: false, exportUsed: false });
                    triggerNotif("Application réinitialisée.");
                  }
                }}
                className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold text-xs px-4 py-2 rounded-xl border border-rose-500/20"
              >Réinitialiser l'application</button>
            </div>
          </div>
        )}

      </main>

      <footer className="hidden sm:block bg-slate-950 border-t border-slate-800/80 px-4 py-4 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© 2026 MastaNote AI+ - Spécial Primaire Bénin (CI à CM2). Tous droits réservés.</p>
          <div className="flex gap-4">
            <span className="text-[10px] text-slate-500">Fichier de base d'import : Notes - CM2</span>
          </div>
        </div>
      </footer>

      {/* ---------------- BARRE DE NAVIGATION MOBILE ---------------- */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur border-t border-slate-800 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => goToTab(item.id)}
                className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition-colors ${
                  activeTab === item.id ? 'text-indigo-400' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.short}
              </button>
            );
          })}
        </div>
      </nav>

      {/* ---------------- RAPPORTS D'ÉTAPE (module en lecture seule) ---------------- */}
      {reportsOpen && (
        <ReportsModule classes={classes} notes={notes} onClose={() => setReportsOpen(false)} />
      )}

      {/* ---------------- ASSISTANT IA : bouton flottant ---------------- */}
      {!assistantOpen && (
        <button
          onClick={() => setAssistantOpen(true)}
          className="fixed bottom-20 sm:bottom-5 right-4 sm:right-5 z-40 bg-gradient-to-br from-indigo-600 to-purple-600 text-white p-3.5 sm:p-4 rounded-full shadow-2xl shadow-indigo-900/40 hover:scale-105 transition-transform"
          title="Assistant MastaNote"
        >
          <Bot className="w-6 h-6" />
        </button>
      )}

      {/* ---------------- ASSISTANT IA : fenêtre de discussion ---------------- */}
      {assistantOpen && (
        <div className="fixed inset-0 sm:inset-auto sm:bottom-5 sm:right-5 z-50 flex items-end sm:items-stretch justify-center sm:justify-end bg-black/40 sm:bg-transparent">
          <div className="bg-slate-950 border border-slate-800 w-full sm:w-[380px] h-[85vh] sm:h-[600px] sm:max-h-[80vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-white" />
                <span className="text-white font-bold text-sm">Assistant MastaNote</span>
              </div>
              <button onClick={() => setAssistantOpen(false)} className="text-white/80 hover:text-white text-lg font-bold">✕</button>
            </div>

            <div ref={assistantScrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {assistantMessages.length === 0 && (
                <div className="text-center text-slate-500 text-xs py-6">
                  👋 Bonjour ! Je suis votre assistant MastaNote. Posez-moi une question, choisissez une suggestion ci-dessous, ou joignez / collez (Ctrl+V) une capture d'écran de votre problème.
                </div>
              )}
              {assistantMessages.map((msg, i) => {
                const { text, actionTab } = msg.role === 'assistant' ? parseAssistantContent(msg.content) : { text: msg.content, actionTab: null };
                return (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
                      msg.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-200'
                    }`}>
                      {msg.images && msg.images.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {msg.images.map((im, k) => (
                            <img key={k} src={im.previewUrl} alt="Capture envoyée" className="h-20 w-auto rounded-lg border border-white/20 object-cover" />
                          ))}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap">{renderTextWithLinks(text)}</p>
                      {actionTab && (
                        <button
                          onClick={() => { goToTab(actionTab); setAssistantOpen(false); }}
                          className="mt-2 bg-white/10 hover:bg-white/20 text-xs font-bold px-3 py-1.5 rounded-lg transition-colors"
                        >
                          Aller à cet écran →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {assistantLoading && (
                <div className="flex justify-start">
                  <div className="bg-slate-800 text-slate-400 rounded-2xl px-3.5 py-2.5 text-sm flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              )}
            </div>

            {assistantMessages.length === 0 && (
              <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
                <button
                  onClick={() => assistantFileInputRef.current?.click()}
                  className="bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-[11px] px-2.5 py-1.5 rounded-full transition-colors flex items-center gap-1"
                >
                  <Paperclip className="w-3 h-3" />
                  Envoyer une capture d'écran
                </button>
                {(ASSISTANT_QUICK_REPLIES[activeTab] || ASSISTANT_QUICK_REPLIES.dashboard).map((q, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendAssistantMessage(q)}
                    className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px] px-2.5 py-1.5 rounded-full transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {(assistantImages.length > 0 || assistantImgBusy) && (
              <div className="border-t border-slate-800 px-3 pt-2.5 shrink-0 space-y-1.5">
                <div className="flex gap-2 flex-wrap">
                  {assistantImages.map(im => (
                    <div key={im.id} className="relative">
                      <img src={im.previewUrl} alt="Capture à envoyer" className="h-14 w-14 object-cover rounded-lg border border-slate-700" />
                      <button
                        onClick={() => setAssistantImages(prev => prev.filter(x => x.id !== im.id))}
                        className="absolute -top-1.5 -right-1.5 bg-slate-950 hover:bg-rose-600 text-white p-0.5 rounded-full border border-slate-700"
                        title="Retirer cette capture"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {assistantImgBusy && (
                    <div className="h-14 w-14 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center">
                      <span className="w-4 h-4 border-2 border-indigo-300/40 border-t-indigo-300 rounded-full animate-spin" />
                    </div>
                  )}
                </div>
                <p className="text-[10px] text-slate-500">Avant d'envoyer, masquez les mots de passe et, si possible, les noms d'élèves visibles.</p>
              </div>
            )}

            <input
              ref={assistantFileInputRef} type="file" accept="image/*" multiple className="hidden"
              onChange={(e) => { addAssistantImages(Array.from(e.target.files || [])); e.target.value = ''; }}
            />

            <div className="border-t border-slate-800 p-3 flex gap-2 shrink-0">
              <button
                onClick={() => assistantFileInputRef.current?.click()}
                disabled={assistantLoading || assistantImages.length >= ASSISTANT_MAX_IMAGES}
                className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-slate-800 text-slate-300 p-2.5 rounded-xl transition-colors"
                title="Joindre une capture d'écran"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={assistantInput}
                onChange={(e) => setAssistantInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSendAssistantMessage(); }}
                placeholder="Question ou capture (Ctrl+V)..."
                disabled={assistantLoading}
                className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 text-sm focus:outline-none focus:border-indigo-500 disabled:opacity-60"
              />
              <button
                onClick={() => handleSendAssistantMessage()}
                disabled={assistantLoading || assistantImgBusy || (!assistantInput.trim() && assistantImages.length === 0)}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white p-2.5 rounded-xl transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}