// Tests du moteur de parcours guidés. Lancer : node src/parcours/moteur.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STATUT,
  evaluerParcours,
  evaluerTous,
  confirmerEtape,
  enregistrerEvenement,
  noterEtapeCourante,
  normaliserProgression,
  progressionVide,
  cleProgression,
  chargerProgressions,
  sauverProgressions
} from './moteur.js';
import { CATALOGUE, ONGLETS_CONNUS } from './catalogue.js';

const parcoursScan = CATALOGUE.parcours.find((p) => p.id === 'saisie-scan');
const evaluer = (ctx, prog) => evaluerParcours(parcoursScan, CATALOGUE.etapes, ctx, prog);
const statuts = (ev) => Object.fromEntries(ev.etapes.map((e) => [e.id, e.statut]));
const classe = (nbEleves) => ({ id: 'class-1', niveau: 'CM2', nbEleves });
const ctxNouveau = { abonnement: 'actif', classe: null, scan: { statut: 'idle' } };
const ctxClasse = (n, scanStatut) => ({ abonnement: 'actif', classe: classe(n), scan: { statut: scanStatut || 'idle' } });
const etape = (ev, id) => ev.etapes.find((e) => e.id === id);

test('nouvel utilisateur sans classe : tout commence au téléchargement de la liste, le reste est bloqué', () => {
  const ev = evaluer(ctxNouveau);
  assert.deepEqual(statuts(ev), { 'preparer-liste': 'a-faire', 'creer-classe': 'a-faire', 'importer-liste': 'bloque', scanner: 'bloque', exporter: 'bloque' });
  assert.equal(ev.courante, 'preparer-liste');
  assert.equal(ev.termines, 0);
  assert.equal(ev.pourcentage, 0);
  assert.equal(ev.complet, false);
  const importer = etape(ev, 'importer-liste');
  assert.equal(importer.passageLibre, false);
  assert.deepEqual(importer.bloquantes, ['creer-classe']);
  const scanner = etape(ev, 'scanner');
  assert.equal(scanner.passageLibre, false);
  assert.ok(scanner.raisonBlocage.includes('élèves'));
  assert.equal(etape(ev, 'exporter').passageLibre, true);
});

test('étape manuelle : la confirmation de l\'utilisateur la valide et fait avancer', () => {
  const prog = confirmerEtape(progressionVide(), 'preparer-liste', 1000);
  const ev = evaluer(ctxNouveau, prog);
  assert.equal(etape(ev, 'preparer-liste').statut, STATUT.TERMINE);
  assert.equal(ev.courante, 'creer-classe');
  assert.equal(ev.termines, 1);
  assert.equal(ev.pourcentage, 20);
});

test('reprise intelligente : classe existante avec sa liste chargée, les étapes 1 à 3 sont validées et on atterrit sur le scan', () => {
  const ev = evaluer(ctxClasse(30));
  assert.deepEqual(statuts(ev), { 'preparer-liste': 'termine', 'creer-classe': 'termine', 'importer-liste': 'termine', scanner: 'a-faire', exporter: 'bloque' });
  assert.equal(ev.courante, 'scanner');
  assert.equal(ev.pourcentage, 60);
  assert.equal(etape(ev, 'importer-liste').detail, '30 élèves chargés');
});

test('classe sans élève : l\'import est à faire, le scan est recommandé après ; la dernière étape visitée est reprise', () => {
  const ev = evaluer(ctxClasse(0));
  assert.deepEqual(statuts(ev), { 'preparer-liste': 'a-faire', 'creer-classe': 'termine', 'importer-liste': 'a-faire', scanner: 'bloque', exporter: 'bloque' });
  assert.equal(etape(ev, 'importer-liste').detail, '0 élève chargé');
  assert.equal(ev.courante, 'preparer-liste');
  const repris = evaluer(ctxClasse(0), noterEtapeCourante(progressionVide(), 'importer-liste', 5));
  assert.equal(repris.courante, 'importer-liste');
  const confirme = evaluer(ctxClasse(0), confirmerEtape(progressionVide(), 'preparer-liste', 6));
  assert.equal(confirme.courante, 'importer-liste');
});

test('scan commencé : l\'étape passe « en cours » pendant l\'analyse et la relecture', () => {
  assert.equal(etape(evaluer(ctxClasse(30, 'analyzing')), 'scanner').statut, STATUT.EN_COURS);
  const ev = evaluer(ctxClasse(30, 'review'));
  assert.equal(etape(ev, 'scanner').statut, STATUT.EN_COURS);
  assert.equal(ev.courante, 'scanner');
  assert.equal(etape(evaluer(ctxClasse(30, 'error')), 'scanner').statut, STATUT.A_FAIRE);
});

test('événements : notes enregistrées puis export fait, le parcours est complet', () => {
  const p1 = enregistrerEvenement(progressionVide(), 'scan-applique', 5);
  const ev1 = evaluer(ctxClasse(30), p1);
  assert.equal(etape(ev1, 'scanner').statut, STATUT.TERMINE);
  assert.equal(etape(ev1, 'exporter').statut, STATUT.A_FAIRE);
  assert.equal(ev1.courante, 'exporter');
  assert.equal(ev1.pourcentage, 80);
  const p2 = enregistrerEvenement(p1, 'export-educmaster', 6);
  const ev2 = evaluer(ctxClasse(30), p2);
  assert.equal(ev2.complet, true);
  assert.equal(ev2.pourcentage, 100);
  assert.equal(ev2.courante, null);
});

test('identifiants inconnus et doublons : ignorés sans erreur', () => {
  const registre = {
    a: { libelle: 'A', phrase: 'a', verifier: () => true },
    b: { libelle: 'B', phrase: 'b', prerequis: ['inconnu'], verifier: () => false }
  };
  const ev = evaluerParcours({ id: 'x', titre: 'X', etapes: ['a', 'fantome', 'b', 'a', 42, null] }, registre, {}, null);
  assert.deepEqual(ev.etapes.map((e) => e.id), ['a', 'b']);
  assert.equal(ev.etapes[1].statut, STATUT.A_FAIRE);
  assert.equal(ev.courante, 'b');
  const vide = evaluerParcours({ id: 'y', etapes: ['rien'] }, registre, {}, undefined);
  assert.equal(vide.total, 0);
  assert.equal(vide.pourcentage, 0);
  assert.equal(vide.complet, false);
  assert.equal(evaluerParcours(null, null, null, null).total, 0);
});

test('prérequis circulaires : aucune boucle, aucune étape figée', () => {
  const registre = {
    a: { libelle: 'A', phrase: 'a', prerequis: ['b'], verifier: () => false },
    b: { libelle: 'B', phrase: 'b', prerequis: ['a'], verifier: () => false },
    c: { libelle: 'C', phrase: 'c', prerequis: ['c'], verifier: () => false }
  };
  const ev = evaluerParcours({ id: 'cycle', etapes: ['a', 'b', 'c'] }, registre, {}, null);
  assert.deepEqual(ev.etapes.map((e) => e.statut), ['a-faire', 'a-faire', 'a-faire']);
});

test('mode essai : les phrases changent, jamais les statuts ni les règles', () => {
  const essai = evaluer({ abonnement: 'demo', classe: classe(5), scan: { statut: 'idle' } });
  const normal = evaluer({ abonnement: 'actif', classe: classe(5), scan: { statut: 'idle' } });
  assert.deepEqual(statuts(essai), statuts(normal));
  assert.ok(etape(essai, 'importer-liste').phrase.includes('essai'));
  assert.ok(etape(essai, 'creer-classe').phrase.includes('abonnement'));
  assert.ok(!etape(normal, 'importer-liste').phrase.includes('essai'));
  assert.ok(etape(essai, 'exporter').phrase.includes('essai'));
});

test('une vérification qui plante est traitée comme « pas fait », sans casser l\'application', () => {
  const registre = {
    c: { libelle: 'C', phrase: 'c', verifier: () => { throw new Error('boum'); }, enCours: () => { throw new Error('boum'); }, detail: () => { throw new Error('boum'); } }
  };
  const ev = evaluerParcours({ id: 'z', etapes: ['c'] }, registre, {}, null);
  assert.equal(ev.etapes[0].statut, STATUT.A_FAIRE);
  assert.equal(ev.etapes[0].detail, '');
});

test('progression : toute valeur abîmée est remise en forme, rien d\'étranger n\'est conservé', () => {
  assert.deepEqual(normaliserProgression(null), progressionVide());
  assert.deepEqual(normaliserProgression('texte'), progressionVide());
  assert.deepEqual(normaliserProgression([1, 2]), progressionVide());
  const p = normaliserProgression({ confirmees: ['a', 'a', 5, '', 'b', '__proto__'], evenements: { x: 1, y: 'non' }, derniere: 12, maj: 'hier', inconnu: true });
  assert.deepEqual(p.confirmees, ['a', 'b']);
  assert.deepEqual(p.evenements, { x: 1 });
  assert.equal(p.derniere, null);
  assert.equal(p.maj, 0);
  assert.equal('inconnu' in p, false);
  const piege = normaliserProgression({ evenements: JSON.parse('{"__proto__":1,"x":1}') });
  assert.deepEqual(piege.evenements, { x: 1 });
  assert.equal(({}).x, undefined);
});

test('les fonctions de progression ne modifient jamais leurs arguments', () => {
  const avant = { version: 1, confirmees: ['a'], evenements: {}, derniere: null, maj: 0 };
  const copie = JSON.stringify(avant);
  confirmerEtape(avant, 'b', 5);
  enregistrerEvenement(avant, 'e', 5);
  noterEtapeCourante(avant, 'c', 5);
  assert.equal(JSON.stringify(avant), copie);
  const ctx = ctxClasse(3);
  const copieCtx = JSON.stringify(ctx);
  evaluer(ctx, avant);
  assert.equal(JSON.stringify(ctx), copieCtx);
});

test('tous les parcours : une progression par parcours et par classe, les parcours sans étape connue sont ignorés', () => {
  const catalogue = { etapes: CATALOGUE.etapes, parcours: [CATALOGUE.parcours.find((p) => p.id === 'saisie-scan'), { id: 'vide', titre: 'Vide', etapes: ['fantome'] }] };
  const progressions = { [cleProgression('saisie-scan', 'class-1')]: enregistrerEvenement(progressionVide(), 'scan-applique', 9) };
  const tous = evaluerTous(catalogue, ctxClasse(30), progressions, 'class-1');
  assert.deepEqual(tous.map((p) => p.id), ['saisie-scan']);
  assert.equal(etape(tous[0], 'scanner').statut, STATUT.TERMINE);
  const autreClasse = evaluerTous(catalogue, ctxClasse(30), progressions, 'class-2');
  assert.equal(etape(autreClasse[0], 'scanner').statut, STATUT.A_FAIRE);
  assert.deepEqual(evaluerTous(null, null, null, null), []);
});

test('clé de progression : seuls les caractères sûrs sont gardés', () => {
  assert.equal(cleProgression('saisie-scan', 'class-1'), 'saisie-scan:class-1');
  assert.equal(cleProgression('a b/c', 'é<script>'), 'abc:script');
  assert.equal(cleProgression('x', ''), 'x:sans-classe');
  assert.equal(cleProgression(undefined, null), 'parcours:sans-classe');
});

test('stockage : lecture, écriture, données abîmées, plafond de 50 progressions, stockage qui refuse', () => {
  const m = new Map();
  const stockage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } };
  assert.deepEqual(chargerProgressions(stockage, 'cle'), {});
  const ecrit = sauverProgressions(stockage, 'cle', { 'saisie-scan:class-1': enregistrerEvenement(progressionVide(), 'scan-applique', 9) });
  assert.equal(ecrit, true);
  assert.equal(chargerProgressions(stockage, 'cle')['saisie-scan:class-1'].evenements['scan-applique'], 9);
  stockage.setItem('cle', '{pas du json');
  assert.deepEqual(chargerProgressions(stockage, 'cle'), {});
  stockage.setItem('cle', '[1,2]');
  assert.deepEqual(chargerProgressions(stockage, 'cle'), {});
  const beaucoup = {};
  for (let i = 0; i < 80; i += 1) beaucoup['p:c' + i] = { ...progressionVide(), maj: i };
  sauverProgressions(stockage, 'cle', beaucoup);
  const reduit = chargerProgressions(stockage, 'cle');
  assert.equal(Object.keys(reduit).length, 50);
  assert.ok('p:c79' in reduit);
  assert.ok(!('p:c0' in reduit));
  assert.equal(sauverProgressions({ setItem() { throw new Error('quota dépassé'); } }, 'cle', {}), false);
  assert.deepEqual(chargerProgressions(null, 'cle'), {});
});

test('intégrité du catalogue : étapes connues, prérequis connus, onglets existants, textes présents', () => {
  const ids = Object.keys(CATALOGUE.etapes);
  assert.ok(ids.length >= 5);
  for (const id of ids) {
    const e = CATALOGUE.etapes[id];
    assert.ok(typeof e.libelle === 'string' && e.libelle.length > 0, 'libellé manquant : ' + id);
    assert.ok(typeof e.phrase === 'string' && e.phrase.length > 0, 'phrase manquante : ' + id);
    assert.ok(typeof e.secours === 'string' && e.secours.length > 0, 'secours manquant : ' + id);
    assert.ok([undefined, 'doux', 'dur'].includes(e.blocage), 'blocage invalide : ' + id);
    for (const pre of e.prerequis || []) assert.ok(ids.includes(pre), 'prérequis inconnu ' + pre + ' dans ' + id);
    if (e.cible && e.cible.onglet) assert.ok(ONGLETS_CONNUS.includes(e.cible.onglet), 'onglet inconnu ' + e.cible.onglet + ' dans ' + id);
    if (e.prerequis && e.prerequis.length > 0) assert.ok(e.raisonBlocage, 'raison de blocage manquante : ' + id);
  }
  const idsParcours = CATALOGUE.parcours.map((p) => p.id);
  assert.equal(new Set(idsParcours).size, idsParcours.length);
  for (const p of CATALOGUE.parcours) {
    assert.equal(new Set(p.etapes).size, p.etapes.length, 'étape en double dans ' + p.id);
    for (const id of p.etapes) assert.ok(ids.includes(id), 'étape inconnue ' + id + ' dans ' + p.id);
  }
});
