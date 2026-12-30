// Tests de l'adaptateur. Lancer : node src/parcours/adaptateur.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { classeDuParcours, construireContexte } from './adaptateur.js';
import { evaluerParcours } from './moteur.js';
import { CATALOGUE } from './catalogue.js';

const DEMO = 'class-1';
const eleves = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1) }));
const demo = (n) => ({ id: DEMO, nom: 'CM2 Émeraude', niveau: 'CM2', eleves: eleves(n) });
const vraie = (id, n) => ({ id, nom: 'Ma classe', niveau: 'CE2', eleves: eleves(n) });
const parcours = CATALOGUE.parcours.find((p) => p.id === 'saisie-scan');
const evaluer = (ctx) => evaluerParcours(parcours, CATALOGUE.etapes, ctx, null);

test('mode essai : la classe d\'exemple compte', () => {
  const c = classeDuParcours({ classes: [demo(3)], selectedClassId: DEMO, trialClassId: DEMO, isTrial: true });
  assert.deepEqual(c, { id: DEMO, nom: 'CM2 Émeraude', niveau: 'CM2', nbEleves: 3, selectionnee: true });
});

test('abonné avec la seule classe d\'exemple : aucune classe à lui', () => {
  assert.equal(classeDuParcours({ classes: [demo(25)], selectedClassId: DEMO, trialClassId: DEMO, isTrial: false }), null);
});

test('abonné, classe d\'exemple sélectionnée mais vraie classe existante : on vise la vraie, non sélectionnée', () => {
  const c = classeDuParcours({ classes: [demo(25), vraie('class-9', 0)], selectedClassId: DEMO, trialClassId: DEMO, isTrial: false });
  assert.equal(c.id, 'class-9');
  assert.equal(c.nbEleves, 0);
  assert.equal(c.selectionnee, false);
});

test('abonné avec sa vraie classe sélectionnée', () => {
  const c = classeDuParcours({ classes: [demo(25), vraie('class-9', 30)], selectedClassId: 'class-9', trialClassId: DEMO, isTrial: false });
  assert.equal(c.id, 'class-9');
  assert.equal(c.nbEleves, 30);
  assert.equal(c.selectionnee, true);
});

test('identifiant sélectionné inconnu : première classe valable', () => {
  assert.equal(classeDuParcours({ classes: [demo(2), vraie('class-9', 1)], selectedClassId: 'zzz', trialClassId: DEMO, isTrial: false }).id, 'class-9');
  assert.equal(classeDuParcours({ classes: [demo(2), vraie('class-9', 1)], selectedClassId: 'zzz', trialClassId: DEMO, isTrial: true }).id, DEMO);
});

test('données abîmées : aucune erreur', () => {
  assert.equal(classeDuParcours({ classes: null, selectedClassId: 'a', trialClassId: DEMO, isTrial: false }), null);
  assert.equal(classeDuParcours({ classes: 'texte', selectedClassId: 'a', trialClassId: DEMO, isTrial: true }), null);
  const c = classeDuParcours({ classes: [null, 5, {}, { id: 'a' }], selectedClassId: 'zzz', trialClassId: DEMO, isTrial: false });
  assert.deepEqual(c, { id: 'a', nom: '', niveau: '', nbEleves: 0, selectionnee: false });
});

test('contexte : valeurs par défaut sûres', () => {
  assert.deepEqual(construireContexte({}), { abonnement: '', classe: null, scan: { statut: 'idle' } });
  const ctx = construireContexte({ classes: [demo(4)], selectedClassId: DEMO, trialClassId: DEMO, abonnement: 'demo', scanStatus: 'review' });
  assert.equal(ctx.abonnement, 'demo');
  assert.equal(ctx.scan.statut, 'review');
  assert.equal(ctx.classe.nbEleves, 4);
});

test('cohérence avec le catalogue : où atterrit chaque type d\'utilisateur', () => {
  const essai = evaluer(construireContexte({ classes: [demo(25)], selectedClassId: DEMO, trialClassId: DEMO, abonnement: 'demo' }));
  assert.equal(essai.courante, 'scanner');
  const sansClasse = evaluer(construireContexte({ classes: [demo(25)], selectedClassId: DEMO, trialClassId: DEMO, abonnement: 'actif' }));
  assert.equal(sansClasse.courante, 'preparer-liste');
  assert.equal(sansClasse.etapes.find((e) => e.id === 'creer-classe').statut, 'a-faire');
  const videe = evaluer(construireContexte({ classes: [demo(25), vraie('class-9', 0)], selectedClassId: DEMO, trialClassId: DEMO, abonnement: 'actif' }));
  assert.equal(videe.etapes.find((e) => e.id === 'creer-classe').statut, 'termine');
  assert.equal(videe.etapes.find((e) => e.id === 'importer-liste').statut, 'a-faire');
  const scanBloque = videe.etapes.find((e) => e.id === 'scanner');
  assert.equal(scanBloque.statut, 'bloque');
  assert.equal(scanBloque.passageLibre, false);
  const prete = evaluer(construireContexte({ classes: [demo(25), vraie('class-9', 30)], selectedClassId: DEMO, trialClassId: DEMO, abonnement: 'actif' }));
  assert.equal(prete.courante, 'scanner');
  assert.equal(prete.etapes.find((e) => e.id === 'exporter').passageLibre, true);
});
