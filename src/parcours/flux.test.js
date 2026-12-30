// Tests des parcours du lot 4. Lancer : node src/parcours/flux.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUE } from './catalogue.js';
import { compterNotes, construireContexte } from './adaptateur.js';
import { cleProgression, enregistrerEvenement, evaluerParcours, evaluerTous, progressionVide } from './moteur.js';

const DEMO = 'class-1';
const eleves = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1) }));
const demo = (n) => ({ id: DEMO, nom: 'CM2 Émeraude', niveau: 'CM2', eleves: eleves(n) });
const vraie = (id, n) => ({ id, nom: 'Ma classe', niveau: 'CE2', eleves: eleves(n) });
const parcours = (id) => CATALOGUE.parcours.find((p) => p.id === id);
const evaluer = (id, ctx, prog) => evaluerParcours(parcours(id), CATALOGUE.etapes, ctx, prog);
const statut = (ev, idEtape) => ev.etapes.find((e) => e.id === idEtape).statut;
const notesDe = (classeId) => ({ [classeId]: { sommative1: { maths: { 1: { note: 13, perf: 1 }, 2: { perf: 1 } } } } });
const ctx = (extra) => construireContexte({ trialClassId: DEMO, abonnement: 'actif', ...extra });

test('les trois parcours, dans l\'ordre de présentation', () => {
  assert.deepEqual(CATALOGUE.parcours.map((p) => p.id), ['classe-educmaster', 'saisie-scan', 'saisie-notes']);
});

test('un prérequis qui ne fait pas partie du parcours est ignoré', () => {
  const registre = {
    a: { libelle: 'A', phrase: 'a', prerequis: ['absent'], verifier: () => false },
    absent: { libelle: 'Absent', phrase: 'x', verifier: () => false }
  };
  assert.equal(evaluerParcours({ id: 'p', etapes: ['a'] }, registre, {}, null).etapes[0].statut, 'a-faire');
  assert.equal(evaluerParcours({ id: 'p', etapes: ['absent', 'a'] }, registre, {}, null).etapes[1].statut, 'bloque');
});

test('parcours « Créer et charger une classe » : de zéro à la liste chargée', () => {
  const sansClasse = evaluer('classe-educmaster', ctx({ classes: [demo(5)], selectedClassId: DEMO }));
  assert.equal(sansClasse.total, 3);
  assert.equal(sansClasse.courante, 'preparer-liste');
  const videe = evaluer('classe-educmaster', ctx({ classes: [vraie('class-9', 0)], selectedClassId: 'class-9' }));
  assert.equal(statut(videe, 'creer-classe'), 'termine');
  assert.equal(statut(videe, 'importer-liste'), 'a-faire');
  const prete = evaluer('classe-educmaster', ctx({ classes: [demo(5), vraie('class-9', 30)], selectedClassId: 'class-9' }));
  assert.equal(prete.complet, true);
  assert.equal(prete.reinitialisable, false);
});

test('parcours « Saisir à la voix ou au clavier » : de la saisie à l\'export', () => {
  const base = ctx({ classes: [vraie('class-9', 30)], selectedClassId: 'class-9' });
  const a = evaluer('saisie-notes', base);
  assert.equal(a.courante, 'saisir-notes');
  assert.equal(statut(a, 'saisir-notes'), 'a-faire');
  assert.equal(statut(a, 'exporter-notes'), 'bloque');
  assert.equal(a.etapes.find((e) => e.id === 'exporter-notes').passageLibre, true);
  assert.equal(a.reinitialisable, true);
  const p1 = enregistrerEvenement(progressionVide(), 'note-enregistree', 5);
  const b = evaluer('saisie-notes', base, p1);
  assert.equal(statut(b, 'saisir-notes'), 'termine');
  assert.equal(b.courante, 'exporter-notes');
  const c = evaluer('saisie-notes', base, enregistrerEvenement(p1, 'export-educmaster', 6));
  assert.equal(c.complet, true);
});

test('des notes déjà saisies valident l\'étape pour une vraie classe, jamais pour la classe d\'exemple', () => {
  const reel = evaluer('saisie-notes', ctx({ classes: [vraie('class-9', 30)], selectedClassId: 'class-9', notes: notesDe('class-9') }));
  assert.equal(statut(reel, 'saisir-notes'), 'termine');
  assert.equal(reel.courante, 'exporter-notes');
  const essai = construireContexte({ classes: [demo(5)], selectedClassId: DEMO, trialClassId: DEMO, abonnement: 'demo', notes: notesDe(DEMO) });
  assert.equal(statut(evaluer('saisie-notes', essai), 'saisir-notes'), 'a-faire');
  const apres = evaluer('saisie-notes', essai, enregistrerEvenement(progressionVide(), 'note-enregistree', 1));
  assert.equal(statut(apres, 'saisir-notes'), 'termine');
});

test('comptage des notes : seules les notes réellement saisies comptent', () => {
  assert.equal(compterNotes(notesDe('c'), 'c'), 1);
  assert.equal(compterNotes(notesDe('c'), 'autre'), 0);
  assert.equal(compterNotes(null, 'c'), 0);
  assert.equal(compterNotes({ c: { e1: { m1: { 1: { note: 0 }, 2: { note: '' }, 3: null, 4: 'x', 5: { note: null } } }, e2: 'texte', e3: null } }, 'c'), 1);
});

test('le contexte porte le nombre de notes et le statut de classe d\'exemple', () => {
  const essai = construireContexte({ classes: [demo(5)], selectedClassId: DEMO, trialClassId: DEMO, abonnement: 'demo', notes: notesDe(DEMO) });
  assert.equal(essai.classe.nbNotes, 1);
  assert.equal(essai.classe.estExemple, true);
  const reel = construireContexte({ classes: [vraie('class-9', 3)], selectedClassId: 'class-9', trialClassId: DEMO, abonnement: 'actif', notes: notesDe('class-9') });
  assert.equal(reel.classe.estExemple, false);
  assert.equal(reel.classe.nbNotes, 1);
  assert.equal(construireContexte({}).classe, null);
});

test('un même événement termine l\'export dans les deux parcours de saisie', () => {
  const base = ctx({ classes: [vraie('class-9', 30)], selectedClassId: 'class-9' });
  const progressions = {
    [cleProgression('saisie-scan', 'class-9')]: enregistrerEvenement(enregistrerEvenement(progressionVide(), 'scan-applique', 1), 'export-educmaster', 2),
    [cleProgression('saisie-notes', 'class-9')]: enregistrerEvenement(enregistrerEvenement(progressionVide(), 'note-enregistree', 1), 'export-educmaster', 2)
  };
  const tous = evaluerTous(CATALOGUE, base, progressions, 'class-9');
  assert.deepEqual(tous.map((p) => [p.id, p.complet, p.reinitialisable]), [['classe-educmaster', true, false], ['saisie-scan', true, true], ['saisie-notes', true, true]]);
});
