// Tests de l'activation des parcours. Lancer : node src/parcours/activation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLE_ACTIVATION, parcoursActifs } from './activation.js';

const faux = () => {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      m.set(k, String(v));
    },
    removeItem: (k) => {
      m.delete(k);
    }
  };
};
const casse = {
  getItem() {
    throw new Error('refus');
  },
  setItem() {
    throw new Error('refus');
  },
  removeItem() {
    throw new Error('refus');
  }
};

test('le drapeau de construction allume les parcours pour tout le monde, même avec ?parcours=0', () => {
  assert.equal(parcoursActifs({ drapeauBuild: true, recherche: '', stockage: faux() }), true);
  assert.equal(parcoursActifs({ drapeauBuild: true, recherche: '?parcours=0', stockage: faux() }), true);
});

test('?parcours=1 allume sur cet appareil et se souvient', () => {
  const s = faux();
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '?parcours=1', stockage: s }), true);
  assert.equal(s.m.get(CLE_ACTIVATION), '1');
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '', stockage: s }), true);
});

test('?parcours=0 éteint et oublie', () => {
  const s = faux();
  parcoursActifs({ drapeauBuild: false, recherche: '?parcours=1', stockage: s });
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '?parcours=0', stockage: s }), false);
  assert.equal(s.m.has(CLE_ACTIVATION), false);
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '', stockage: s }), false);
});

test('par défaut, rien n\'est visible ; les autres paramètres et valeurs sont ignorés', () => {
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '', stockage: faux() }), false);
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '?admin=1', stockage: faux() }), false);
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '?parcours=2', stockage: faux() }), false);
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '?parcours=oui', stockage: faux() }), false);
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: undefined, stockage: null }), false);
  assert.equal(parcoursActifs({}), false);
});

test('plusieurs paramètres dans l\'adresse', () => {
  const s = faux();
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '?admin=1&parcours=1', stockage: s }), true);
  assert.equal(s.m.get(CLE_ACTIVATION), '1');
});

test('stockage qui refuse : aucune erreur, l\'activation ne dure que pour cette page', () => {
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '?parcours=1', stockage: casse }), true);
  assert.equal(parcoursActifs({ drapeauBuild: false, recherche: '', stockage: casse }), false);
});
