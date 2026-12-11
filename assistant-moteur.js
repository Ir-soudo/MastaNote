// ==========================================================
// MOTEUR DE L'ASSISTANT — réponse progressive, mémoire des questions fréquentes, plafond par utilisateur,
// limite de requêtes simultanées, repli ordonné entre les clés Gemini (voir gemini-cles.js), délais et annulation.
// À placer à la racine du dépôt, à côté de server.js et de gemini-cles.js. Aucune dépendance.
//
// Format de la réponse, au choix de l'application (champ « format » de la requête) :
//   « sse »  : text/event-stream, un événement « data: {...} » par morceau et des lignes « : ping » comme signal de vie.
//              C'est le format que Render recommande pour les réponses en continu : les intermédiaires le laissent passer.
//   sinon    : une ligne JSON par événement (anciennes versions de l'application), décrite ci-dessous.
// Événements (en lignes JSON, ou dans « data: » en SSE) :
//   {"ping":1,"remplissage":"…"}  début immédiat (le remplissage force les intermédiaires à laisser passer le flux)
//   {"ping":1}                     signal de vie toutes les 8 s tant que la réponse n'a pas commencé
//   {"t":"texte"}                  un morceau de la réponse
//   {"error":"message"}            un problème, expliqué en français
//   {"fin":true}                   fin du flux
// L'application sait déjà lire « t » et « error » et ignore le reste.
//
// Variables d'environnement (toutes facultatives) :
//   GEMINI_API_KEY                   clé principale
//   GEMINI_API_KEY_SECOURS           clé de secours d'un projet PAYANT (jamais un second compte gratuit)
//   ASSISTANT_CACHE_HEURES           durée de la mémoire des questions, en heures (24 ; 0 = désactivée)
//   ASSISTANT_CACHE_MAX              nombre maximal de réponses mémorisées (300)
//   ASSISTANT_QUOTA_PAR_UTILISATEUR  questions par jour et par utilisateur (30 ; 0 = illimité)
//   ASSISTANT_CONCURRENCE            appels simultanés à Gemini (3)
//   ASSISTANT_DELAI_FILE_S           attente maximale dans la file (8)
//   ASSISTANT_DELAI_ENTETE_S         délai avant d'abandonner un essai sans réponse initiale (25)
//   ASSISTANT_DELAI_TOTAL_S          durée maximale d'une réponse (90)
//   ASSISTANT_REFLEXION              minimal | low | medium | high | aucune (low)
//   ASSISTANT_MAX_SORTIE             longueur maximale de la réponse, en jetons (2048)
//
// Tests intégrés :  node assistant-moteur.js --autotest
// ==========================================================
import { analyserErreurGemini, creerReserve, formaterHeureBenin, lireCles } from './gemini-cles.js';

export const CONSIGNE_REPONSE_RAPIDE =
  "\n\nSois concis : va droit au but, en quelques phrases, et ne développe que si on te le demande. " +
  "Si l'utilisateur écrit des noms d'élèves ou d'autres données personnelles, rappelle-lui gentiment de ne pas en saisir dans l'assistant.";

export function lireReglages(env = process.env) {
  const entier = (valeur, defaut, min = 0) => {
    const n = parseInt(valeur, 10);
    return Number.isFinite(n) && n >= min ? n : defaut;
  };
  return {
    cacheHeures: entier(env.ASSISTANT_CACHE_HEURES, 24),
    cacheMax: entier(env.ASSISTANT_CACHE_MAX, 300, 1),
    quotaUtilisateur: entier(env.ASSISTANT_QUOTA_PAR_UTILISATEUR, 30),
    concurrence: entier(env.ASSISTANT_CONCURRENCE, 3, 1),
    delaiFileMs: entier(env.ASSISTANT_DELAI_FILE_S, 8) * 1000,
    delaiEnteteMs: entier(env.ASSISTANT_DELAI_ENTETE_S, 25, 1) * 1000,
    delaiTotalMs: entier(env.ASSISTANT_DELAI_TOTAL_S, 90, 1) * 1000,
    reflexion: ['minimal', 'low', 'medium', 'high', 'aucune'].includes(env.ASSISTANT_REFLEXION) ? env.ASSISTANT_REFLEXION : 'low',
    maxSortieJetons: entier(env.ASSISTANT_MAX_SORTIE, 2048, 64)
  };
}

/**
 * Clé de mémoire d'une question, ou null si elle ne doit pas être mémorisée : seule une PREMIÈRE question courte, sans capture
 * et sans numéro long (matricule, téléphone), est mémorisable. La clé tient compte de l'onglet, de la formule, du niveau et de l'essai.
 */
export function cleCache(messages, context) {
  if (!Array.isArray(messages) || messages.length !== 1) return null;
  const m = messages[0];
  if (!m || m.role !== 'user' || typeof m.content !== 'string') return null;
  if (Array.isArray(m.images) && m.images.length > 0) return null;
  const brut = m.content.trim();
  if (brut.length < 3 || brut.length > 300) return null;
  if (/\d{6,}/.test(brut)) return null;
  const normalise = brut
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (normalise.length < 3) return null;
  const c = context || {};
  return [c.activeTab || '', c.statutAbonnement || '', c.niveau || '', c.isTrial ? 'essai' : '', normalise].join('|');
}

export function creerCache({ ttlMs, max = 300, maintenant = () => Date.now() } = {}) {
  const entrees = new Map();
  const stats = { succes: 0, echecs: 0 };
  return {
    lire(cle) {
      if (!(ttlMs > 0)) return null;
      const e = entrees.get(cle);
      if (!e) {
        stats.echecs += 1;
        return null;
      }
      if (maintenant() - e.t >= ttlMs) {
        entrees.delete(cle);
        stats.echecs += 1;
        return null;
      }
      stats.succes += 1;
      return e.texte;
    },
    ecrire(cle, texte) {
      if (!(ttlMs > 0) || !cle || !texte) return;
      if (entrees.has(cle)) entrees.delete(cle);
      entrees.set(cle, { texte, t: maintenant() });
      while (entrees.size > max) entrees.delete(entrees.keys().next().value);
    },
    taille: () => entrees.size,
    stats: () => ({ succes: stats.succes, echecs: stats.echecs, entrees: entrees.size })
  };
}

/** Plafond de questions par utilisateur sur une fenêtre glissante (24 h par défaut). max <= 0 : pas de plafond. */
export function creerQuotaUtilisateur({ max, fenetreMs = 24 * 3600 * 1000, maintenant = () => Date.now() } = {}) {
  const compteurs = new Map();
  const nettoyer = () => {
    if (compteurs.size < 2000) return;
    const t = maintenant();
    for (const [id, c] of compteurs) if (t - c.debut >= fenetreMs) compteurs.delete(id);
  };
  return {
    essayer(id) {
      if (!(max > 0)) return { ok: true, restant: Infinity, renouvellement: 0 };
      nettoyer();
      const t = maintenant();
      let c = compteurs.get(id);
      if (!c || t - c.debut >= fenetreMs) {
        c = { debut: t, n: 0 };
        compteurs.set(id, c);
      }
      if (c.n >= max) return { ok: false, restant: 0, renouvellement: c.debut + fenetreMs };
      c.n += 1;
      return { ok: true, restant: max - c.n, renouvellement: c.debut + fenetreMs };
    },
    rembourser(id) {
      const c = compteurs.get(id);
      if (c && c.n > 0) c.n -= 1;
    }
  };
}

/** Limite le nombre d'appels simultanés. acquerir(delaiMs) renvoie une fonction de libération, ou null si l'attente est trop longue. */
export function creerSemaphore(max) {
  let actifs = 0;
  const file = [];
  const creerLiberateur = () => {
    let libere = false;
    return () => {
      if (libere) return;
      libere = true;
      actifs -= 1;
      passer();
    };
  };
  function passer() {
    while (actifs < max && file.length > 0) {
      const attente = file.shift();
      clearTimeout(attente.minuteur);
      actifs += 1;
      attente.resolve(creerLiberateur());
    }
  }
  return {
    acquerir(delaiMs) {
      if (actifs < max) {
        actifs += 1;
        return Promise.resolve(creerLiberateur());
      }
      return new Promise((resolve) => {
        const attente = {
          resolve,
          minuteur: setTimeout(() => {
            const i = file.indexOf(attente);
            if (i >= 0) file.splice(i, 1);
            resolve(null);
          }, delaiMs)
        };
        if (attente.minuteur.unref) attente.minuteur.unref();
        file.push(attente);
      });
    },
    actifs: () => actifs,
    enAttente: () => file.length
  };
}

function messageErreur(analyse) {
  if (!analyse) return "L'assistant n'a pas pu répondre. Réessayez dans un instant.";
  switch (analyse.categorie) {
    case 'requete':
      return "L'assistant n'a pas pu traiter cette demande. Reformulez votre question, ou retirez la capture d'écran si vous en avez joint une.";
    case 'surcharge':
      return "Le service d'intelligence artificielle est surchargé. Réessayez dans quelques instants.";
    case 'reseau':
      return "L'assistant ne parvient pas à joindre le service d'intelligence artificielle. Réessayez dans un instant.";
    default:
      return "L'assistant n'a pas pu répondre. Réessayez dans un instant.";
  }
}

/**
 * Fabrique le moteur. Dépendances à fournir : apiBase, modele, construireContenus(messages), construirePrompt(context, avecWeb).
 * Facultatives : identifier(req) → identifiant de l'utilisateur, env, reglages (surcharge), fetchImpl, journal, maintenant, dormir.
 * Renvoie { repondre(req, res, messages, context), etat() }.
 */
export function creerMoteurAssistant({
  env = process.env,
  reglages: surcharge = {},
  fetchImpl = (...args) => fetch(...args),
  journal = console,
  maintenant = () => Date.now(),
  dormir = (ms, signal) =>
    new Promise((resolve) => {
      const minuteur = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(minuteur);
            resolve();
          },
          { once: true }
        );
      }
    }),
  apiBase,
  modele,
  construireContenus,
  construirePrompt,
  identifier = async () => ''
} = {}) {
  if (!apiBase || !modele || typeof construireContenus !== 'function' || typeof construirePrompt !== 'function') {
    throw new Error('creerMoteurAssistant : apiBase, modele, construireContenus et construirePrompt sont requis.');
  }
  const reg = { ...lireReglages(env), ...surcharge };
  const reserve = creerReserve({ cles: lireCles(env), maintenant, journal });
  const cache = creerCache({ ttlMs: reg.cacheHeures * 3600 * 1000, max: reg.cacheMax, maintenant });
  const quotaUtilisateur = creerQuotaUtilisateur({ max: reg.quotaUtilisateur, maintenant });
  const semaphore = creerSemaphore(reg.concurrence);
  const compteurs = { questions: 0, memoire: 0, appelsGemini: 0, echecsGemini: 0, limitesUtilisateur: 0, fileSaturee: 0 };
  let reflexionRefusee = false; // devient vrai si le modèle refuse le réglage de réflexion : on s'en passe ensuite

  function configGeneration(avecReflexion) {
    const config = { maxOutputTokens: reg.maxSortieJetons };
    if (avecReflexion) config.thinkingConfig = { thinkingLevel: reg.reflexion };
    return config;
  }

  async function identifierSur(req) {
    try {
      const id = await identifier(req);
      if (id) return String(id);
    } catch (e) {
      /* repli sur l'adresse ci-dessous */
    }
    const entete = (req && req.headers && req.headers['x-forwarded-for']) || (req && req.ip) || 'inconnu';
    return 'ip:' + String(entete).split(',')[0].trim();
  }

  // Ouvre le flux auprès de Gemini, avec repli entre les clés et essais bornés. Renvoie { reponse, tentative, liaison }, { annule } ou { erreur }.
  async function ouvrirFlux(corps, signal) {
    const essaisMax = 5;
    let derniere = null;
    for (let essai = 0; essai < essaisMax; essai += 1) {
      const choix = reserve.choisir();
      if (!choix) break;
      const tentative = new AbortController();
      const liaison = () => tentative.abort();
      signal.addEventListener('abort', liaison, { once: true });
      const minuteurEntete = setTimeout(() => tentative.abort(), reg.delaiEnteteMs);
      if (minuteurEntete.unref) minuteurEntete.unref();
      let reponse;
      try {
        compteurs.appelsGemini += 1;
        reponse = await fetchImpl(apiBase + '/models/' + modele + ':streamGenerateContent?alt=sse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': choix.cle },
          body: JSON.stringify({ ...corps, generationConfig: configGeneration(!reflexionRefusee && reg.reflexion !== 'aucune') }),
          signal: tentative.signal
        });
      } catch (err) {
        clearTimeout(minuteurEntete);
        signal.removeEventListener('abort', liaison);
        if (signal.aborted) return { annule: true };
        compteurs.echecsGemini += 1;
        derniere = analyserErreurGemini(0, '');
        const decision = reserve.signalerEchec(choix.id, derniere);
        if (decision.action === 'reessayer') await dormir(decision.attenteMs, signal);
        continue;
      }
      clearTimeout(minuteurEntete);
      if (reponse.ok) {
        reserve.signalerSucces(choix.id);
        return { reponse, tentative, liaison };
      }
      signal.removeEventListener('abort', liaison);
      const texteErreur = await reponse.text().catch(() => '');
      if (reponse.status === 400 && !reflexionRefusee && /thinking/i.test(texteErreur)) {
        reflexionRefusee = true;
        journal.warn("[assistant] Le modèle refuse le réglage de réflexion : on continue sans ce réglage.");
        continue;
      }
      const analyse = analyserErreurGemini(reponse.status, texteErreur, reponse.headers && reponse.headers.get ? reponse.headers.get('retry-after') : null);
      derniere = analyse;
      compteurs.echecsGemini += 1;
      journal.warn(
        '[assistant] Gemini a refusé la demande : ' + analyse.categorie + ' (' + analyse.statut + ')' + (analyse.quotaId ? ', limite ' + analyse.quotaId : '') + (analyse.message ? ' — ' + analyse.message : '')
      );
      const decision = reserve.signalerEchec(choix.id, analyse);
      if (decision.action === 'abandonner') return { erreur: messageErreur(analyse) };
      if (decision.action === 'reessayer') await dormir(decision.attenteMs, signal);
    }
    return { erreur: reserve.toutesIndisponibles() ? reserve.messageAttente() : messageErreur(derniere) };
  }

  async function repondre(req, res, messages, context) {
    compteurs.questions += 1;
    const controleur = new AbortController();
    const signal = controleur.signal;
    res.on('close', () => controleur.abort());

    // Début immédiat : les en-têtes partent avant que Gemini réponde, et un remplissage force les intermédiaires à laisser passer le flux.
    // Format « sse » (text/event-stream) à la demande de l'application ; sinon lignes JSON, comme pour les anciennes versions.
    const sse = Boolean(req && req.body && req.body.format === 'sse');
    res.status(200);
    res.setHeader('Content-Type', sse ? 'text/event-stream; charset=utf-8' : 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();
    const ecrireBrut = (texte) => {
      if (!res.writableEnded && !res.destroyed) res.write(texte);
    };
    const ecrire = (objet) => ecrireBrut(sse ? 'data: ' + JSON.stringify(objet) + '\n\n' : JSON.stringify(objet) + '\n');
    ecrireBrut(sse ? ': ' + ' '.repeat(2048) + '\n\n' : JSON.stringify({ ping: 1, remplissage: ' '.repeat(2048) }) + '\n');
    const battement = setInterval(() => ecrireBrut(sse ? ': ping\n\n' : JSON.stringify({ ping: 1 }) + '\n'), 8000);
    if (battement.unref) battement.unref();

    async function traiter() {
      const cle = cleCache(messages, context);
      if (cle) {
        const memo = cache.lire(cle);
        if (memo) {
          compteurs.memoire += 1;
          ecrire({ t: memo });
          return;
        }
      }
      if (reserve.toutesIndisponibles()) {
        ecrire({ error: reserve.messageAttente() });
        return;
      }
      const idUtilisateur = await identifierSur(req);
      const quota = quotaUtilisateur.essayer(idUtilisateur);
      if (!quota.ok) {
        compteurs.limitesUtilisateur += 1;
        ecrire({
          error:
            'Vous avez atteint votre limite de ' + reg.quotaUtilisateur + " questions par jour à l'assistant. Elle se renouvelle vers " + formaterHeureBenin(quota.renouvellement) + ' (heure du Bénin). Les réponses déjà mémorisées restent disponibles.'
        });
        return;
      }
      const liberer = await semaphore.acquerir(reg.delaiFileMs);
      if (!liberer) {
        compteurs.fileSaturee += 1;
        quotaUtilisateur.rembourser(idUtilisateur);
        ecrire({ error: "L'assistant est très sollicité en ce moment. Réessayez dans quelques secondes." });
        return;
      }
      try {
        const corps = {
          system_instruction: { parts: [{ text: construirePrompt(context, false) + CONSIGNE_REPONSE_RAPIDE }] },
          contents: construireContenus(messages)
        };
        const ouverture = await ouvrirFlux(corps, signal);
        if (ouverture.annule) return;
        if (ouverture.erreur) {
          quotaUtilisateur.rembourser(idUtilisateur);
          ecrire({ error: ouverture.erreur });
          return;
        }

        const decodeur = new TextDecoder();
        let tampon = '';
        let texte = '';
        let raisonFin = '';
        let interrompu = false;
        let delaiTotal = false;
        const minuteurTotal = setTimeout(() => {
          delaiTotal = true;
          ouverture.tentative.abort();
        }, reg.delaiTotalMs);
        if (minuteurTotal.unref) minuteurTotal.unref();
        try {
          for await (const morceau of ouverture.reponse.body) {
            tampon += decodeur.decode(morceau, { stream: true });
            let fin = tampon.indexOf('\n');
            while (fin >= 0) {
              const ligne = tampon.slice(0, fin).replace(/\r$/, '');
              tampon = tampon.slice(fin + 1);
              fin = tampon.indexOf('\n');
              if (ligne.indexOf('data:') !== 0) continue;
              const brut = ligne.slice(5).trim();
              if (!brut || brut === '[DONE]') continue;
              let data = null;
              try {
                data = JSON.parse(brut);
              } catch (e) {
                continue;
              }
              const candidat = data && data.candidates && data.candidates[0];
              const parties = (candidat && candidat.content && candidat.content.parts) || [];
              const extrait = parties.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('');
              if (candidat && candidat.finishReason) raisonFin = candidat.finishReason;
              if (extrait) {
                texte += extrait;
                ecrire({ t: extrait });
              }
            }
          }
        } catch (err) {
          if (signal.aborted) return; // le client a quitté : rien à écrire
          interrompu = true;
          ecrire({ error: delaiTotal ? "L'assistant met trop de temps à répondre. Réessayez." : 'La réponse a été interrompue. Réessayez.' });
        } finally {
          clearTimeout(minuteurTotal);
          signal.removeEventListener('abort', ouverture.liaison);
        }
        if (!texte) {
          quotaUtilisateur.rembourser(idUtilisateur);
          if (!interrompu) {
            ecrire({
              error:
                raisonFin === 'MAX_TOKENS'
                  ? 'La réponse a été coupée avant de commencer. Posez la question plus simplement.'
                  : raisonFin === 'SAFETY'
                    ? 'Cette question ne peut pas recevoir de réponse. Reformulez-la.'
                    : "Désolé, je n'ai pas pu générer de réponse. Réessayez."
            });
          }
          return;
        }
        if (cle && !interrompu && texte.length >= 20 && (raisonFin === 'STOP' || raisonFin === '')) cache.ecrire(cle, texte);
      } finally {
        liberer();
      }
    }

    try {
      await traiter();
    } catch (err) {
      journal.error('[assistant] erreur inattendue : ' + (err && err.message));
      ecrire({ error: 'Erreur interne du serveur lors de la génération de la réponse.' });
    } finally {
      clearInterval(battement);
      ecrire({ fin: true });
      if (!res.writableEnded) res.end();
    }
  }

  function etat() {
    return {
      cles: reserve.etat(),
      cache: cache.stats(),
      compteurs: { ...compteurs },
      reflexionRefusee,
      concurrence: { actifs: semaphore.actifs(), enAttente: semaphore.enAttente(), max: reg.concurrence },
      reglages: { ...reg }
    };
  }

  return { repondre, etat };
}

// ==========================================================
// TESTS INTÉGRÉS — ne s'exécutent que par « node assistant-moteur.js --autotest », jamais quand le serveur importe ce fichier.
// ==========================================================
if (process.argv.includes('--autotest') && String(process.argv[1] || '').endsWith('assistant-moteur.js')) {
  const { default: test } = await import('node:test');
  const assert = (await import('node:assert/strict')).default;

  const encodeur = new TextEncoder();
  const evenementSse = (texte) => 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: texte }] } }] }) + '\r\n\r\n';
  const finSse = (raison = 'STOP') => 'data: ' + JSON.stringify({ candidates: [{ finishReason: raison }] }) + '\r\n\r\n';
  const flux = (textes, raison = 'STOP') => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    text: async () => '',
    body: (async function* () {
      for (const t of textes) yield encodeur.encode(evenementSse(t));
      yield encodeur.encode(finSse(raison));
    })()
  });
  const erreur = (statut, corps) => ({ ok: false, status: statut, headers: { get: () => null }, text: async () => (typeof corps === 'string' ? corps : JSON.stringify(corps)), body: null });
  const quotaJour = {
    error: {
      code: 429,
      status: 'RESOURCE_EXHAUSTED',
      message: 'You exceeded your current quota.',
      details: [
        { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }
      ]
    }
  };

  const fausseReponse = () => {
    const ecouteurs = {};
    return {
      statutHttp: null,
      entetes: {},
      ecrits: [],
      writableEnded: false,
      destroyed: false,
      status(code) { this.statutHttp = code; return this; },
      setHeader(nom, valeur) { this.entetes[nom.toLowerCase()] = valeur; },
      flushHeaders() {},
      write(s) { this.ecrits.push(String(s)); return true; },
      end() { this.writableEnded = true; this.emettre('close'); },
      on(nom, fn) { (ecouteurs[nom] = ecouteurs[nom] || []).push(fn); return this; },
      emettre(nom) { (ecouteurs[nom] || []).forEach((fn) => fn()); },
      fermer() { this.destroyed = true; this.emettre('close'); },
      evenements() { return this.ecrits.join('').split('\n').filter(Boolean).map((l) => JSON.parse(l)); }
    };
  };

  const contexte = { activeTab: 'dashboard', statutAbonnement: 'essai', niveau: 'CM2', isTrial: true };
  const question = (texte) => [{ role: 'user', content: texte }];
  const lireTexte = (ev) => ev.filter((e) => typeof e.t === 'string').map((e) => e.t).join('');
  const lireErreur = (ev) => (ev.find((e) => e.error) || {}).error;

  const creerBanc = ({ file = [], env = {}, reglages = {} } = {}) => {
    const appels = [];
    let t = Date.parse('2026-12-05T10:00:00Z');
    const h = { maintenant: () => t, avancer: (ms) => { t += ms; } };
    const fetchImpl = async (url, options) => {
      appels.push({ url, corps: JSON.parse(options.body), cle: options.headers['x-goog-api-key'], signal: options.signal });
      const suivant = file.shift();
      if (!suivant) throw new Error('réponse simulée manquante');
      return typeof suivant === 'function' ? suivant(options) : suivant;
    };
    const moteur = creerMoteurAssistant({
      env: { GEMINI_API_KEY: 'CLE-A', GEMINI_API_KEY_SECOURS: 'CLE-B', ...env },
      reglages,
      fetchImpl,
      journal: { warn() {}, error() {}, log() {} },
      maintenant: h.maintenant,
      dormir: async () => {},
      apiBase: 'https://exemple.test/v1beta',
      modele: 'modele-test',
      construireContenus: (messages) => messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      construirePrompt: () => 'PROMPT',
      identifier: async (req) => req.uid || 'anonyme'
    });
    return { moteur, appels, file, h };
  };
  const poser = async (banc, texte, uid = 'u1') => {
    const res = fausseReponse();
    await banc.moteur.repondre({ uid }, res, question(texte), contexte);
    return { res, ev: res.evenements() };
  };

  test('mémoire : seules les premières questions simples, sans capture ni numéro long, sont mémorisables', () => {
    const ctx = { activeTab: 'saisie', statutAbonnement: 'premium', niveau: 'CM2', isTrial: false };
    const a = cleCache([{ role: 'user', content: 'Comment saisir mes notes ?' }], ctx);
    const b = cleCache([{ role: 'user', content: '  comment saisir  MES notes' }], ctx);
    const accents = cleCache([{ role: 'user', content: 'Où est l’élève ?' }], ctx);
    assert.ok(a && a === b);
    assert.ok(accents && accents.endsWith('ou est l eleve'));
    assert.equal(cleCache([{ role: 'user', content: 'Comment saisir mes notes ?', images: [{ base64: 'x' }] }], ctx), null);
    assert.equal(cleCache([{ role: 'user', content: 'a b c' }, { role: 'assistant', content: 'oui' }, { role: 'user', content: 'Comment saisir mes notes ?' }], ctx), null);
    assert.equal(cleCache([{ role: 'user', content: 'Mon matricule est 20240001234' }], ctx), null);
    assert.equal(cleCache([{ role: 'user', content: 'x'.repeat(301) }], ctx), null);
    assert.equal(cleCache([{ role: 'user', content: 'Hi' }], ctx), null);
    assert.notEqual(cleCache([{ role: 'user', content: 'Comment saisir mes notes ?' }], { ...ctx, niveau: 'CI' }), a);
    assert.equal(cleCache('pas un tableau', ctx), null);
  });

  test('mémoire : durée de vie, taille maximale, désactivation', () => {
    let t = 1000;
    const c = creerCache({ ttlMs: 1000, max: 2, maintenant: () => t });
    c.ecrire('a', 'A');
    c.ecrire('b', 'B');
    c.ecrire('c', 'C');
    assert.equal(c.lire('a'), null);
    assert.equal(c.lire('b'), 'B');
    assert.equal(c.lire('c'), 'C');
    t += 1000;
    assert.equal(c.lire('b'), null);
    const coupe = creerCache({ ttlMs: 0 });
    coupe.ecrire('a', 'A');
    assert.equal(coupe.lire('a'), null);
  });

  test('plafond par utilisateur : compte, bloque, rend le crédit, renouvelle après la fenêtre', () => {
    let t = 0;
    const q = creerQuotaUtilisateur({ max: 2, fenetreMs: 1000, maintenant: () => t });
    assert.equal(q.essayer('u').ok, true);
    assert.equal(q.essayer('u').ok, true);
    const refus = q.essayer('u');
    assert.equal(refus.ok, false);
    assert.equal(refus.renouvellement, 1000);
    q.rembourser('u');
    assert.equal(q.essayer('u').ok, true);
    assert.equal(q.essayer('autre').ok, true);
    t = 1000;
    assert.equal(q.essayer('u').ok, true);
    assert.equal(creerQuotaUtilisateur({ max: 0 }).essayer('u').ok, true);
  });

  test('limite d\'appels simultanés : file d\'attente, délai dépassé, libération', async () => {
    const s = creerSemaphore(2);
    const a = await s.acquerir(10);
    const b = await s.acquerir(10);
    assert.equal(typeof a, 'function');
    assert.equal(typeof b, 'function');
    assert.equal(s.actifs(), 2);
    assert.equal(await s.acquerir(20), null);
    const enAttente = s.acquerir(500);
    assert.equal(s.enAttente(), 1);
    a();
    a();
    const c = await enAttente;
    assert.equal(typeof c, 'function');
    assert.equal(s.actifs(), 2);
    b();
    c();
    assert.equal(s.actifs(), 0);
  });

  test('réglages : valeurs par défaut et valeurs absurdes', () => {
    const d = lireReglages({});
    assert.equal(d.cacheHeures, 24);
    assert.equal(d.quotaUtilisateur, 30);
    assert.equal(d.concurrence, 3);
    assert.equal(d.reflexion, 'low');
    assert.equal(d.delaiEnteteMs, 25000);
    assert.equal(d.delaiTotalMs, 90000);
    const x = lireReglages({ ASSISTANT_CACHE_HEURES: '0', ASSISTANT_QUOTA_PAR_UTILISATEUR: 'abc', ASSISTANT_CONCURRENCE: '0', ASSISTANT_REFLEXION: 'nimporte', ASSISTANT_DELAI_ENTETE_S: '-5' });
    assert.equal(x.cacheHeures, 0);
    assert.equal(x.quotaUtilisateur, 30);
    assert.equal(x.concurrence, 3);
    assert.equal(x.reflexion, 'low');
    assert.equal(x.delaiEnteteMs, 25000);
    assert.equal(lireReglages({ ASSISTANT_REFLEXION: 'aucune' }).reflexion, 'aucune');
  });

  test('flux : réponse en morceaux dès le début, puis mémorisée (la deuxième fois, aucun appel)', async () => {
    const banc = creerBanc({ file: [flux(['Pour saisir ', 'vos notes, ', "ouvrez l'onglet Saisie."])] });
    const a = await poser(banc, 'Comment saisir mes notes ?', 'u1');
    assert.ok(a.res.entetes['content-type'].includes('ndjson'));
    assert.ok(a.ev[0].ping);
    assert.ok(a.ev[0].remplissage.length >= 2000);
    assert.deepEqual(a.ev.filter((e) => typeof e.t === 'string').map((e) => e.t), ['Pour saisir ', 'vos notes, ', "ouvrez l'onglet Saisie."]);
    assert.equal(a.ev[a.ev.length - 1].fin, true);
    assert.equal(banc.appels.length, 1);
    assert.equal(banc.appels[0].cle, 'CLE-A');
    assert.ok(banc.appels[0].url.includes(':streamGenerateContent?alt=sse'));
    assert.equal(banc.appels[0].corps.generationConfig.thinkingConfig.thinkingLevel, 'low');
    assert.ok(banc.appels[0].corps.system_instruction.parts[0].text.includes('PROMPT'));
    const b = await poser(banc, 'comment saisir mes notes', 'u2');
    assert.equal(banc.appels.length, 1);
    assert.equal(lireTexte(b.ev), "Pour saisir vos notes, ouvrez l'onglet Saisie.");
    const tout = a.res.ecrits.join('') + b.res.ecrits.join('');
    assert.ok(!tout.includes('CLE-A') && !tout.includes('CLE-B'));
  });

  test('bascule : quota du jour sur la principale, le secours répond, puis il sert directement', async () => {
    const banc = creerBanc({ file: [erreur(429, quotaJour), flux(['Réponse du secours, assez longue pour être mémorisée.'])] });
    const a = await poser(banc, 'Comment scanner un registre complet ?');
    assert.equal(lireTexte(a.ev), 'Réponse du secours, assez longue pour être mémorisée.');
    assert.deepEqual(banc.appels.map((x) => x.cle), ['CLE-A', 'CLE-B']);
    assert.equal(banc.moteur.etat().cles[0].etat, 'en pause');
    banc.file.push(flux(['Autre réponse du secours, également assez longue.']));
    const b = await poser(banc, 'À quoi sert la page de garde ?');
    assert.deepEqual(banc.appels.map((x) => x.cle), ['CLE-A', 'CLE-B', 'CLE-B']);
    assert.equal(lireTexte(b.ev), 'Autre réponse du secours, également assez longue.');
  });

  test('quota épuisé partout : message clair, et les réponses mémorisées restent disponibles', async () => {
    const banc = creerBanc({ file: [flux(["Réponse mémorisée avant l'épuisement du quota."]), erreur(429, quotaJour), erreur(429, quotaJour)] });
    await poser(banc, 'Comment saisir mes notes ?');
    const b = await poser(banc, 'Comment importer ma liste EducMaster ?');
    const message = lireErreur(b.ev);
    assert.ok(message.includes('quota') && message.includes('heure du Bénin'));
    assert.equal(banc.appels.length, 3);
    const c = await poser(banc, 'Comment saisir mes notes ?');
    assert.equal(banc.appels.length, 3);
    assert.equal(lireTexte(c.ev), "Réponse mémorisée avant l'épuisement du quota.");
    const d = await poser(banc, 'Une toute nouvelle question');
    assert.ok(lireErreur(d.ev).includes('quota'));
    assert.equal(banc.appels.length, 3);
  });

  test('surcharge (503) : un nouvel essai sur la même clé', async () => {
    const banc = creerBanc({ file: [erreur(503, { error: { code: 503, status: 'UNAVAILABLE', message: 'overloaded' } }), flux(['Réponse obtenue au deuxième essai, assez longue.'])] });
    const a = await poser(banc, 'Que veut dire Perfectionnement ?');
    assert.deepEqual(banc.appels.map((x) => x.cle), ['CLE-A', 'CLE-A']);
    assert.equal(lireTexte(a.ev), 'Réponse obtenue au deuxième essai, assez longue.');
  });

  test('réflexion refusée par le modèle : on réessaie sans ce réglage, sans pénaliser la clé', async () => {
    const banc = creerBanc({
      file: [erreur(400, { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'thinking_level is not supported by this model' } }), flux(['Réponse sans réglage de réflexion, assez longue.'])]
    });
    const a = await poser(banc, 'Comment utiliser la saisie vocale ?');
    assert.equal(banc.appels.length, 2);
    assert.ok(banc.appels[0].corps.generationConfig.thinkingConfig);
    assert.equal(banc.appels[1].corps.generationConfig.thinkingConfig, undefined);
    assert.equal(banc.moteur.etat().reflexionRefusee, true);
    assert.equal(banc.moteur.etat().cles[0].etat, 'disponible');
    assert.equal(lireTexte(a.ev), 'Réponse sans réglage de réflexion, assez longue.');
    banc.file.push(flux(['Une autre réponse, elle aussi assez longue.']));
    await poser(banc, 'Une autre question pour vérifier');
    assert.equal(banc.appels[2].corps.generationConfig.thinkingConfig, undefined);
  });

  test('le client quitte en cours de route : Gemini est interrompu, aucune erreur n\'est écrite', async () => {
    let signalVu = null;
    const enCours = (options) => {
      signalVu = options.signal;
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => '',
        body: (async function* () {
          yield encodeur.encode(evenementSse('Début de réponse'));
          await new Promise((resolve) => options.signal.addEventListener('abort', resolve));
          throw Object.assign(new Error('interrompu'), { name: 'AbortError' });
        })()
      };
    };
    const banc = creerBanc({ file: [enCours] });
    const res = fausseReponse();
    const promesse = banc.moteur.repondre({ uid: 'u1' }, res, question('Comment activer ma licence ?'), contexte);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.ok(res.evenements().some((e) => e.t === 'Début de réponse'));
    res.fermer();
    await promesse;
    assert.equal(signalVu.aborted, true);
    assert.ok(!res.evenements().some((e) => e.error));
  });

  test('plafond par utilisateur : message clair, réponses mémorisées libres, renouvellement après 24 h', async () => {
    const banc = creerBanc({
      env: { ASSISTANT_QUOTA_PAR_UTILISATEUR: '2' },
      file: [flux(['Première réponse, assez longue pour être gardée.']), flux(['Deuxième réponse, assez longue pour être gardée.'])]
    });
    await poser(banc, 'Première question distincte', 'u1');
    await poser(banc, 'Deuxième question distincte', 'u1');
    const c = await poser(banc, 'Troisième question distincte', 'u1');
    assert.ok(lireErreur(c.ev).includes('limite'));
    assert.equal(banc.appels.length, 2);
    const d = await poser(banc, 'Première question distincte', 'u1');
    assert.equal(lireTexte(d.ev), 'Première réponse, assez longue pour être gardée.');
    assert.equal(banc.appels.length, 2);
    banc.file.push(flux(["Réponse pour l'autre utilisateur, assez longue pour passer."]));
    await poser(banc, "Question de l'autre utilisateur", 'u2');
    assert.equal(banc.appels.length, 3);
    banc.h.avancer(24 * 3600 * 1000 + 1000);
    banc.file.push(flux(['Réponse après renouvellement, assez longue pour passer.']));
    const f = await poser(banc, 'Troisième question distincte', 'u1');
    assert.equal(banc.appels.length, 4);
    assert.equal(lireTexte(f.ev), 'Réponse après renouvellement, assez longue pour passer.');
  });

  test('en-tête trop lent : l\'essai est abandonné, puis un message clair, sans blocage', async () => {
    const pendu = (options) =>
      new Promise((_, rejeter) => options.signal.addEventListener('abort', () => rejeter(Object.assign(new Error('abandon'), { name: 'AbortError' }))));
    const banc = creerBanc({ reglages: { delaiEnteteMs: 20 }, file: [pendu, pendu, pendu, pendu, pendu] });
    const a = await poser(banc, 'Une question qui reste sans réponse');
    assert.ok(lireErreur(a.ev));
    assert.ok(banc.appels.length >= 3 && banc.appels.length <= 5);
  });

  test('mauvaise requête : aucune bascule, message de reformulation, crédit rendu', async () => {
    const banc = creerBanc({
      env: { ASSISTANT_QUOTA_PAR_UTILISATEUR: '1' },
      file: [erreur(400, { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'Invalid JSON payload received.' } }), flux(['Réponse après correction, assez longue pour passer.'])]
    });
    const a = await poser(banc, 'Question avec une capture illisible', 'u1');
    assert.ok(lireErreur(a.ev).includes('Reformulez'));
    assert.equal(banc.appels.length, 1);
    const b = await poser(banc, 'Question reformulée', 'u1');
    assert.equal(lireTexte(b.ev), 'Réponse après correction, assez longue pour passer.');
  });

  const evenementsSse = (res) =>
    res.ecrits
      .join('')
      .split('\n\n')
      .filter((bloc) => bloc.startsWith('data: '))
      .map((bloc) => JSON.parse(bloc.slice(6)));

  test('format SSE : text/event-stream, commentaire de remplissage, événements « data: », aucun ping JSON', async () => {
    const banc = creerBanc({ file: [flux(['Réponse ', 'en SSE, assez longue pour être mémorisée.'])] });
    const res = fausseReponse();
    await banc.moteur.repondre({ uid: 'u1', body: { format: 'sse' } }, res, question('Comment utiliser le mode SSE ?'), contexte);
    assert.ok(res.entetes['content-type'].startsWith('text/event-stream'));
    const brut = res.ecrits.join('');
    assert.ok(brut.startsWith(': '));
    assert.ok(brut.split('\n\n')[0].length >= 2000);
    const evenements = evenementsSse(res);
    assert.equal(lireTexte(evenements), 'Réponse en SSE, assez longue pour être mémorisée.');
    assert.equal(evenements[evenements.length - 1].fin, true);
    assert.ok(!brut.includes('"ping"'));
    assert.ok(!brut.includes('CLE-A') && !brut.includes('CLE-B'));
  });

  test('format SSE : les erreurs arrivent aussi en événements « data: », puis la fin du flux', async () => {
    const banc = creerBanc({ file: [erreur(429, quotaJour), erreur(429, quotaJour)] });
    const res = fausseReponse();
    await banc.moteur.repondre({ uid: 'u1', body: { format: 'sse' } }, res, question('Question sans clé disponible'), contexte);
    const evenements = evenementsSse(res);
    const message = (evenements.find((e) => e.error) || {}).error;
    assert.ok(message && message.includes('quota'));
    assert.equal(evenements[evenements.length - 1].fin, true);
  });
}