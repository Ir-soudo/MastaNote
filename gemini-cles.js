// ==========================================================
// GESTIONNAIRE DE CLÉS GEMINI — repli ordonné, mise en pause sur quota, lecture des erreurs, messages d'attente.
// À placer à la racine du dépôt, à côté de server.js. Aucune dépendance.
//
// RÈGLES DE CONDUITE
// - L'ordre des clés est une PRIORITÉ, pas une rotation : la clé principale sert d'abord ; la clé de secours
//   (GEMINI_API_KEY_SECOURS) ne sert que lorsque la principale est en pause ou en panne.
// - Les limites de Gemini s'appliquent par PROJET, pas par clé. Ce module ne sert PAS à multiplier un quota gratuit avec
//   plusieurs comptes ou projets : contourner une limite documentée est interdit par les conditions de Google.
//   La clé de secours est faite pour un projet PAYANT.
// - Sur une erreur de quota (429), la clé est mise en pause (le délai indiqué par Google, ou jusqu'au renouvellement
//   quotidien) : elle n'est jamais martelée.
// - Aucune clé n'apparaît dans l'état exposé, les messages ou les journaux.
//
// Tests intégrés :  node gemini-cles.js --autotest
// ==========================================================

const SECONDE = 1000;

/** Lit les clés dans l'environnement : la principale d'abord, le secours ensuite. Doublons et valeurs vides ignorés. */
export function lireCles(env = process.env) {
  const vues = new Set();
  const liste = [];
  const ajouter = (id, valeur) => {
    const cle = String(valeur || '').trim();
    if (!cle || vues.has(cle)) return;
    vues.add(cle);
    liste.push({ id, cle });
  };
  ajouter('principale', env.GEMINI_API_KEY);
  ajouter('secours', env.GEMINI_API_KEY_SECOURS);
  return liste;
}

/**
 * Classe une erreur de Gemini. Renvoie { categorie, statut, delaiSecondes, quotaId, quotaMetric, message } avec
 * categorie : 'quota-jour' | 'quota-minute' | 'quota-autre' | 'surcharge' | 'auth' | 'requete' | 'reseau' | 'autre'.
 * `statut` 0 = la requête n'a pas abouti (réseau). Le corps est lu s'il est en JSON, ignoré sinon.
 */
export function analyserErreurGemini(statut, corpsTexte = '', retryAfterEntete = null) {
  let corps = null;
  try {
    corps = JSON.parse(corpsTexte);
  } catch (e) {
    corps = null;
  }
  const erreur = (corps && corps.error) || {};
  const statutGoogle = String(erreur.status || '');
  const message = String(erreur.message || '');
  const details = Array.isArray(erreur.details) ? erreur.details : [];

  let quotaId = '';
  let quotaMetric = '';
  let delai = null;
  for (const d of details) {
    const type = String((d && d['@type']) || '');
    if (/QuotaFailure/i.test(type) && Array.isArray(d.violations) && d.violations[0]) {
      quotaId = String(d.violations[0].quotaId || '');
      quotaMetric = String(d.violations[0].quotaMetric || '');
    }
    if (/RetryInfo/i.test(type) && d.retryDelay) {
      const m = String(d.retryDelay).match(/([\d.]+)s/);
      if (m) delai = Math.ceil(parseFloat(m[1]));
    }
  }
  if (delai === null && retryAfterEntete) {
    const n = parseInt(retryAfterEntete, 10);
    if (Number.isFinite(n) && n >= 0) delai = n;
  }

  const texte = quotaId + ' ' + message;
  let categorie = 'autre';
  if (statut === 429 || statutGoogle === 'RESOURCE_EXHAUSTED') {
    if (/PerDay|per day|daily|limit:\s*0/i.test(texte)) categorie = 'quota-jour';
    else if (/PerMinute|per minute/i.test(texte)) categorie = 'quota-minute';
    else categorie = 'quota-autre';
  } else if (
    statut === 401 ||
    statut === 403 ||
    statutGoogle === 'UNAUTHENTICATED' ||
    statutGoogle === 'PERMISSION_DENIED' ||
    /API key not valid|API_KEY_INVALID|API key expired/i.test(message)
  ) {
    categorie = 'auth';
  } else if ([500, 502, 503, 504].includes(statut) || ['UNAVAILABLE', 'INTERNAL', 'DEADLINE_EXCEEDED'].includes(statutGoogle)) {
    categorie = 'surcharge';
  } else if (statut === 400 || statut === 404) {
    categorie = 'requete';
  } else if (statut === 0) {
    categorie = 'reseau';
  }
  return { categorie, statut, delaiSecondes: delai, quotaId, quotaMetric, message: message.slice(0, 200) };
}

/** Prochain minuit, heure du Pacifique (renouvellement des quotas quotidiens de Gemini), en millisecondes. */
export function prochainMinuitPacifique(maintenantMs) {
  const parties = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric'
  }).formatToParts(new Date(maintenantMs));
  const valeur = (type) => Number((parties.find((p) => p.type === type) || {}).value || 0);
  const secondesDuJour = (valeur('hour') % 24) * 3600 + valeur('minute') * 60 + valeur('second');
  return maintenantMs - (maintenantMs % 1000) + (86400 - secondesDuJour) * 1000;
}

/** « 09 h 00 » : l'heure du Bénin (UTC+1, sans changement d'heure) d'un instant donné. */
export function formaterHeureBenin(ms) {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(ms))
    .replace(':', ' h ');
}

/**
 * Réserve de clés. `cles` : [{ id, cle }] dans l'ordre de priorité. `maintenant` et `journal` sont injectables (tests).
 * - choisir(exclues) : la première clé disponible, ou null. Renvoie { id, cle }.
 * - signalerEchec(id, analyse) : met la clé en pause si besoin et renvoie { action, attenteMs } avec
 *   action = 'autre-cle' (passer à la clé suivante) | 'reessayer' (même clé après attenteMs) | 'abandonner'.
 * - signalerSucces(id) : remet les échecs à zéro.
 * - etat() : l'état de chaque clé, SANS la clé. messageAttente() : le message à montrer quand tout est en pause.
 */
export function creerReserve({ cles = [], maintenant = () => Date.now(), journal = console } = {}) {
  const etats = cles.map(({ id, cle }) => ({ id, cle, pauseJusqua: 0, renouvellement: 0, raison: '', echecs: 0, dernierCode: '', appels: 0 }));
  const estDisponible = (e) => e.pauseJusqua <= maintenant();

  function choisir(exclues = new Set()) {
    const e = etats.find((x) => estDisponible(x) && !exclues.has(x.id));
    if (!e) return null;
    e.appels += 1;
    return { id: e.id, cle: e.cle };
  }

  function signalerSucces(id) {
    const e = etats.find((x) => x.id === id);
    if (!e) return;
    e.echecs = 0;
    e.raison = '';
    e.dernierCode = 'ok';
  }

  function signalerEchec(id, analyse) {
    const e = etats.find((x) => x.id === id);
    if (!e) return { action: 'abandonner', attenteMs: 0 };
    const t = maintenant();
    e.dernierCode = analyse.categorie + (analyse.statut ? ' (' + analyse.statut + ')' : '');
    e.echecs += 1;
    const detail = [analyse.quotaId, analyse.quotaMetric].filter(Boolean).join(' / ');
    const pause = (jusqua, raison, renouvellement = 0) => {
      e.pauseJusqua = jusqua;
      e.raison = raison;
      e.renouvellement = renouvellement;
      journal.warn("[assistant] clé « " + e.id + " » en pause jusqu'à " + formaterHeureBenin(jusqua) + ' (heure du Bénin) : ' + raison + (detail ? ' — ' + detail : ''));
    };
    switch (analyse.categorie) {
      case 'quota-jour': {
        const renouvellement = prochainMinuitPacifique(t);
        pause(renouvellement + 60 * SECONDE, 'quota-jour', renouvellement);
        return { action: 'autre-cle', attenteMs: 0 };
      }
      case 'quota-minute': {
        const s = Math.min(120, Math.max(5, analyse.delaiSecondes || 30));
        pause(t + s * SECONDE, 'quota-minute');
        return { action: 'autre-cle', attenteMs: 0 };
      }
      case 'quota-autre': {
        const s = Math.min(600, Math.max(30, analyse.delaiSecondes || 60));
        pause(t + s * SECONDE, 'quota-autre');
        return { action: 'autre-cle', attenteMs: 0 };
      }
      case 'auth':
        pause(t + 30 * 60 * SECONDE, 'auth');
        return { action: 'autre-cle', attenteMs: 0 };
      case 'requete':
        return { action: 'abandonner', attenteMs: 0 }; // une mauvaise requête serait refusée par toutes les clés
      default: {
        if (e.echecs >= 3) pause(t + 10 * SECONDE, analyse.categorie); // plusieurs échecs de suite : on laisse souffler cette clé
        return { action: 'reessayer', attenteMs: Math.min(3000, 700 * e.echecs) };
      }
    }
  }

  function toutesIndisponibles() {
    return etats.length === 0 || etats.every((e) => !estDisponible(e));
  }

  function etat() {
    const t = maintenant();
    return etats.map((e) => ({
      id: e.id,
      etat: estDisponible(e) ? 'disponible' : 'en pause',
      resteSecondes: Math.max(0, Math.ceil((e.pauseJusqua - t) / SECONDE)),
      raison: e.raison,
      dernierCode: e.dernierCode,
      appels: e.appels
    }));
  }

  function messageAttente() {
    if (etats.length === 0) return "L'assistant n'est pas configuré sur le serveur.";
    const t = maintenant();
    const enPause = etats.filter((e) => e.pauseJusqua > t);
    if (enPause.length === 0) return "L'assistant est momentanément indisponible. Réessayez dans un instant.";
    const proche = enPause.reduce((a, b) => (a.pauseJusqua <= b.pauseJusqua ? a : b)); // le service reprend quand la première clé reprend
    if (proche.raison === 'auth') return "L'assistant est momentanément indisponible (problème de configuration du service). Réessayez plus tard ou contactez le support.";
    if (proche.raison === 'quota-jour') {
      return "Le quota gratuit de l'assistant est atteint pour aujourd'hui. Il se renouvelle vers " + formaterHeureBenin(proche.renouvellement) + ' (heure du Bénin). Les réponses déjà mémorisées restent disponibles.';
    }
    const s = Math.max(1, Math.ceil((proche.pauseJusqua - t) / SECONDE));
    return "L'assistant est très sollicité en ce moment. Réessayez dans " + s + ' seconde' + (s > 1 ? 's' : '') + '.';
  }

  return { choisir, signalerSucces, signalerEchec, toutesIndisponibles, etat, messageAttente, nombre: etats.length };
}

// ==========================================================
// TESTS INTÉGRÉS — ne s'exécutent que par « node gemini-cles.js --autotest », jamais quand le serveur importe ce fichier.
// ==========================================================
if (process.argv.includes('--autotest') && String(process.argv[1] || '').endsWith('gemini-cles.js')) {
  const { default: test } = await import('node:test');
  const assert = (await import('node:assert/strict')).default;

  const horloge = (iso) => {
    let t = Date.parse(iso);
    return { maintenant: () => t, avancer: (ms) => { t += ms; }, regler: (autre) => { t = Date.parse(autre); } };
  };
  const journalMuet = { warn: () => {} };
  const corpsQuota = (quotaId, retry) =>
    JSON.stringify({
      error: {
        code: 429,
        message: 'You exceeded your current quota.',
        status: 'RESOURCE_EXHAUSTED',
        details: [
          { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId }] },
          ...(retry ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: retry }] : [])
        ]
      }
    });
  const erreurJson = (code, status, message) => JSON.stringify({ error: { code, status, message } });

  test('clés : la principale puis le secours, doublons et valeurs vides ignorés', () => {
    assert.deepEqual(lireCles({ GEMINI_API_KEY: ' a ', GEMINI_API_KEY_SECOURS: 'z' }), [{ id: 'principale', cle: 'a' }, { id: 'secours', cle: 'z' }]);
    assert.deepEqual(lireCles({ GEMINI_API_KEY: 'a', GEMINI_API_KEY_SECOURS: 'a' }).map((c) => c.id), ['principale']);
    assert.deepEqual(lireCles({ GEMINI_API_KEY_SECOURS: 'z' }).map((c) => c.id), ['secours']);
    assert.deepEqual(lireCles({ GEMINI_API_KEY: '   ' }), []);
    assert.deepEqual(lireCles({}), []);
  });

  test('erreurs : quotas par jour, par minute, limite nulle, délai de reprise', () => {
    const jour = analyserErreurGemini(429, corpsQuota('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '37s'));
    assert.equal(jour.categorie, 'quota-jour');
    assert.equal(jour.delaiSecondes, 37);
    assert.equal(jour.quotaId, 'GenerateRequestsPerDayPerProjectPerModel-FreeTier');
    assert.ok(jour.quotaMetric.includes('free_tier_requests'));
    const minute = analyserErreurGemini(429, corpsQuota('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '12.5s'));
    assert.equal(minute.categorie, 'quota-minute');
    assert.equal(minute.delaiSecondes, 13);
    assert.equal(analyserErreurGemini(429, erreurJson(429, 'RESOURCE_EXHAUSTED', 'Quota exceeded for metric: x, limit: 0')).categorie, 'quota-jour');
    const autre = analyserErreurGemini(429, erreurJson(429, 'RESOURCE_EXHAUSTED', 'Resource has been exhausted'), '20');
    assert.equal(autre.categorie, 'quota-autre');
    assert.equal(autre.delaiSecondes, 20);
  });

  test('erreurs : surcharge, authentification, mauvaise requête, réseau', () => {
    assert.equal(analyserErreurGemini(503, erreurJson(503, 'UNAVAILABLE', 'The model is overloaded.')).categorie, 'surcharge');
    assert.equal(analyserErreurGemini(502, '<html>Bad gateway</html>').categorie, 'surcharge');
    assert.equal(analyserErreurGemini(400, erreurJson(400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.')).categorie, 'auth');
    assert.equal(analyserErreurGemini(403, erreurJson(403, 'PERMISSION_DENIED', 'denied')).categorie, 'auth');
    assert.equal(analyserErreurGemini(400, erreurJson(400, 'INVALID_ARGUMENT', 'Invalid JSON payload')).categorie, 'requete');
    assert.equal(analyserErreurGemini(404, '').categorie, 'requete');
    assert.equal(analyserErreurGemini(0, '').categorie, 'reseau');
    assert.equal(analyserErreurGemini(418, '').categorie, 'autre');
  });

  test('minuit du Pacifique : hiver, été, et pile à minuit', () => {
    assert.equal(prochainMinuitPacifique(Date.parse('2026-12-05T10:00:00Z')), Date.parse('2026-12-06T08:00:00Z'));
    assert.equal(prochainMinuitPacifique(Date.parse('2026-07-05T10:00:00Z')), Date.parse('2026-07-06T07:00:00Z'));
    assert.equal(prochainMinuitPacifique(Date.parse('2026-12-05T08:00:00Z')), Date.parse('2026-12-06T08:00:00Z'));
  });

  test('heure du Bénin : 09 h 00 en hiver, 08 h 00 en été pour le renouvellement', () => {
    assert.equal(formaterHeureBenin(Date.parse('2026-12-06T08:00:00Z')), '09 h 00');
    assert.equal(formaterHeureBenin(Date.parse('2026-07-06T07:00:00Z')), '08 h 00');
  });

  test('réserve : ordre de priorité et bascule sur le secours quand le quota du jour est atteint', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const r = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }, { id: 'secours', cle: 'CLE-B' }], maintenant: h.maintenant, journal: journalMuet });
    assert.equal(r.choisir().id, 'principale');
    const action = r.signalerEchec('principale', analyserErreurGemini(429, corpsQuota('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '30s')));
    assert.deepEqual(action, { action: 'autre-cle', attenteMs: 0 });
    assert.equal(r.choisir().id, 'secours');
    assert.equal(r.choisir(new Set(['secours'])), null);
    h.regler('2026-12-06T08:00:30Z');
    assert.equal(r.choisir(new Set(['secours'])), null); // la marge d'une minute n'est pas écoulée
    h.regler('2026-12-06T08:02:00Z');
    assert.equal(r.choisir().id, 'principale');
  });

  test('réserve : quota par minute et quota autre, avec leurs bornes', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const r = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }], maintenant: h.maintenant, journal: journalMuet });
    r.signalerEchec('principale', { categorie: 'quota-minute', statut: 429, delaiSecondes: 2 }); // au moins 5 s
    h.avancer(4000);
    assert.equal(r.choisir(), null);
    h.avancer(1000);
    assert.equal(r.choisir().id, 'principale');
    r.signalerEchec('principale', { categorie: 'quota-minute', statut: 429, delaiSecondes: 999 }); // au plus 120 s
    h.avancer(119000);
    assert.equal(r.choisir(), null);
    h.avancer(1000);
    assert.equal(r.choisir().id, 'principale');
    r.signalerEchec('principale', { categorie: 'quota-autre', statut: 429, delaiSecondes: null }); // 60 s par défaut
    h.avancer(59000);
    assert.equal(r.choisir(), null);
    h.avancer(1000);
    assert.ok(r.choisir());
  });

  test('réserve : erreur d\'authentification = pause de 30 minutes ; mauvaise requête = aucune pause', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const r = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }], maintenant: h.maintenant, journal: journalMuet });
    assert.deepEqual(r.signalerEchec('principale', { categorie: 'auth', statut: 403 }), { action: 'autre-cle', attenteMs: 0 });
    h.avancer(29 * 60 * 1000);
    assert.equal(r.choisir(), null);
    h.avancer(60 * 1000);
    assert.ok(r.choisir());
    assert.deepEqual(r.signalerEchec('principale', { categorie: 'requete', statut: 400 }), { action: 'abandonner', attenteMs: 0 });
    assert.ok(r.choisir());
  });

  test('réserve : surcharges = réessais de plus en plus espacés, puis dix secondes de repos', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const r = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }], maintenant: h.maintenant, journal: journalMuet });
    const surcharge = { categorie: 'surcharge', statut: 503 };
    assert.deepEqual(r.signalerEchec('principale', surcharge), { action: 'reessayer', attenteMs: 700 });
    assert.deepEqual(r.signalerEchec('principale', surcharge), { action: 'reessayer', attenteMs: 1400 });
    assert.ok(r.choisir());
    assert.deepEqual(r.signalerEchec('principale', surcharge), { action: 'reessayer', attenteMs: 2100 });
    assert.equal(r.choisir(), null);
    h.avancer(10000);
    assert.ok(r.choisir());
  });

  test('réserve : un succès remet les échecs à zéro', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const r = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }], maintenant: h.maintenant, journal: journalMuet });
    const surcharge = { categorie: 'surcharge', statut: 503 };
    r.signalerEchec('principale', surcharge);
    r.signalerEchec('principale', surcharge);
    r.signalerSucces('principale');
    assert.deepEqual(r.signalerEchec('principale', surcharge), { action: 'reessayer', attenteMs: 700 });
    assert.equal(r.etat()[0].etat, 'disponible');
  });

  test('messages d\'attente : quota du jour, quota par minute, rien de configuré', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const r = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }], maintenant: h.maintenant, journal: journalMuet });
    assert.ok(r.messageAttente().includes('indisponible'));
    r.signalerEchec('principale', { categorie: 'quota-jour', statut: 429 });
    const m = r.messageAttente();
    assert.ok(m.includes('quota'));
    assert.ok(m.includes('09 h 00'));
    assert.ok(m.includes('heure du Bénin'));
    assert.equal(r.toutesIndisponibles(), true);
    const r2 = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }], maintenant: h.maintenant, journal: journalMuet });
    r2.signalerEchec('principale', { categorie: 'quota-minute', statut: 429, delaiSecondes: 42 });
    assert.ok(r2.messageAttente().includes('42 secondes'));
    assert.ok(creerReserve({ cles: [], maintenant: h.maintenant, journal: journalMuet }).messageAttente().includes('pas configuré'));
  });

  test('aucune clé ne fuit : ni dans l\'état, ni dans les journaux, ni dans les messages', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const lignes = [];
    const r = creerReserve({
      cles: [{ id: 'principale', cle: 'CLE-A-SECRETE' }, { id: 'secours', cle: 'CLE-B-SECRETE' }],
      maintenant: h.maintenant,
      journal: { warn: (m) => lignes.push(String(m)) }
    });
    r.choisir();
    r.signalerEchec('principale', analyserErreurGemini(429, corpsQuota('GenerateRequestsPerDayPerProjectPerModel-FreeTier')));
    r.signalerEchec('secours', { categorie: 'auth', statut: 403 });
    const tout = JSON.stringify(r.etat()) + lignes.join(' ') + r.messageAttente();
    assert.ok(!tout.includes('CLE-A-SECRETE'));
    assert.ok(!tout.includes('CLE-B-SECRETE'));
    assert.ok(lignes.length >= 2);
    assert.equal(r.etat()[0].etat, 'en pause');
    assert.equal(r.etat()[0].raison, 'quota-jour');
    assert.ok(r.etat()[0].resteSecondes > 0);
  });

  test('réserve : les clés exclues sont ignorées', () => {
    const h = horloge('2026-12-05T10:00:00Z');
    const r = creerReserve({ cles: [{ id: 'principale', cle: 'CLE-A' }, { id: 'secours', cle: 'CLE-B' }], maintenant: h.maintenant, journal: journalMuet });
    assert.equal(r.choisir(new Set(['principale'])).id, 'secours');
    assert.equal(r.choisir(new Set(['principale', 'secours'])), null);
  });
}