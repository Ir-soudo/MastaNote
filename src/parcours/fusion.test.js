// Tests de la fusion des confirmations. Lancer : node src/parcours/fusion.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { fusionnerConfirmations } from './fusion.js';
import { cleProgression, confirmerEtape, enregistrerEvenement, evaluerTous, progressionVide } from './moteur.js';
import { CATALOGUE } from './catalogue.js';
import { construireContexte } from './adaptateur.js';

const cleGlobale = cleProgression('saisie-scan', '');
const cleClasse = cleProgression('saisie-scan', 'class-9');

test('la confirmation sans classe est ajoutée à la progression de la classe, sans rien modifier', () => {
  const base = { [cleGlobale]: confirmerEtape(progressionVide(), 'preparer-liste', 1) };
  const copie = JSON.stringify(base);
  const fusion = fusionnerConfirmations(CATALOGUE.parcours, base, 'class-9');
  assert.deepEqual(fusion[cleClasse].confirmees, ['preparer-liste']);
  assert.equal(JSON.stringify(base), copie);
});

test('les événements et la dernière étape de la classe sont conservés', () => {
  const locale = enregistrerEvenement(confirmerEtape(progressionVide(), 'creer-classe', 5), 'scan-applique', 6);
  const base = { [cleGlobale]: confirmerEtape(progressionVide(), 'preparer-liste', 1), [cleClasse]: locale };
  const fusion = fusionnerConfirmations(CATALOGUE.parcours, base, 'class-9');
  assert.deepEqual(fusion[cleClasse].confirmees.sort(), ['creer-classe', 'preparer-liste']);
  assert.equal(fusion[cleClasse].evenements['scan-applique'], 6);
  assert.equal(fusion[cleClasse].derniere, 'creer-classe');
});

test('sans confirmation globale ou avec des valeurs abîmées : aucune erreur', () => {
  assert.deepEqual(fusionnerConfirmations(CATALOGUE.parcours, {}, 'class-9'), {});
  assert.deepEqual(fusionnerConfirmations(null, null, null), {});
  assert.deepEqual(fusionnerConfirmations([null, 5, { id: 42 }], { x: 1 }, 'c'), { x: 1 });
  const abimee = fusionnerConfirmations(CATALOGUE.parcours, { [cleGlobale]: 'texte' }, 'class-9');
  assert.equal(abimee[cleClasse], undefined);
});

test('avec le moteur : l\'étape confirmée avant la création de la classe reste validée ensuite', () => {
  const base = { [cleGlobale]: confirmerEtape(progressionVide(), 'preparer-liste', 1) };
  const ctx = construireContexte({
    classes: [{ id: 'class-9', nom: 'Ma classe', niveau: 'CE2', eleves: [] }],
    selectedClassId: 'class-9',
    trialClassId: 'class-1',
    abonnement: 'actif'
  });
  const ev = evaluerTous(CATALOGUE, ctx, fusionnerConfirmations(CATALOGUE.parcours, base, 'class-9'), 'class-9').find((p) => p.id === 'saisie-scan');
  assert.equal(ev.etapes.find((e) => e.id === 'preparer-liste').statut, 'termine');
  assert.equal(ev.etapes.find((e) => e.id === 'creer-classe').statut, 'termine');
  assert.equal(ev.courante, 'importer-liste');
});
