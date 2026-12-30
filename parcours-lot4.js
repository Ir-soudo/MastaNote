// ==========================================================
// SCRIPT À USAGE UNIQUE — LOT 4 DES PARCOURS GUIDÉS.
//   node parcours-lot4.js --verifier            : contrôle seulement, n'écrit RIEN
//   node parcours-lot4.js                       : applique le lot 4
//   node parcours-lot4.js --extraits-rapports   : LECTURE SEULE : affiche des passages du module des rapports d'étape
// Chaque repère essentiel doit être trouvé UNE seule fois, sinon RIEN n'est écrit. Ce qui est déjà présent est ignoré.
// Copies des originaux dans /tmp/. À supprimer après usage (ne pas l'enregistrer dans Git).
// ==========================================================
import fs from 'node:fs';

const SEULEMENT_VERIFIER = process.argv.includes('--verifier');
const EXTRAITS_RAPPORTS = process.argv.includes('--extraits-rapports');

const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const motif = (ancre) => new RegExp(ancre.trim().split(/\s+/).map(echapper).join('\\s+'), 'g');
const compter = (texte, ancre) => (texte.match(motif(ancre)) || []).length;
const masquer = (t) =>
  String(t)
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, 'AIza***')
    .replace(/sk_(live|test)_[0-9A-Za-z]+/g, 'sk_***')
    .replace(/gh[pousr]_[0-9A-Za-z]{20,}/g, 'gh***')
    .replace(/([A-Za-z0-9_-]{32,})/g, (m) => (/^[A-Za-z]+$/.test(m) ? m : m.slice(0, 4) + '***'));

// ---------- Mode lecture seule : module des rapports ----------
if (EXTRAITS_RAPPORTS) {
  const rm = fs.existsSync('src/reports/ReportsModule.tsx') ? fs.readFileSync('src/reports/ReportsModule.tsx', 'utf8').split('\n') : null;
  if (!rm) {
    console.log('src/reports/ReportsModule.tsx est introuvable : lancez ce script à la racine du projet.');
    process.exit(1);
  }
  const titre = (t) => console.log('\n===== ' + t + ' =====');
  const autour = (regex, avant, apres, max, limite) => {
    const garder = new Set();
    let trouvees = 0;
    rm.forEach((l, i) => {
      if (regex.test(l) && trouvees < (limite || 999)) {
        trouvees += 1;
        for (let k = Math.max(0, i - avant); k <= Math.min(rm.length - 1, i + apres); k += 1) garder.add(k);
      }
    });
    const indices = [...garder].sort((a, b) => a - b).slice(0, max);
    let precedent = -2;
    indices.forEach((i) => {
      if (i !== precedent + 1) console.log('   ...');
      console.log(String(i + 1).padStart(5) + '  ' + masquer(rm[i]).slice(0, 160));
      precedent = i;
    });
    if (indices.length === 0) console.log('aucune ligne trouvée');
  };
  titre('ReportsModule.tsx : début (importations et types), 70 lignes');
  rm.slice(0, 70).forEach((l, i) => console.log(String(i + 1).padStart(5) + '  ' + masquer(l).slice(0, 160)));
  titre('ReportsModule.tsx : fonction principale et propriétés');
  autour(/export default function ReportsModule/, 0, 30, 40, 1);
  titre('ReportsModule.tsx : messages et conditions (ce qui bloque ou manque)');
  autour(/triggerNotif|alert\(|disabled=|Aucun|aucun|Renseignez|requis|obligatoire|Veuillez|manquant/, 0, 0, 50);
  titre('ReportsModule.tsx : titres et boutons');
  autour(/<h2|<h3|<button/, 0, 0, 45);
  console.log('\nFin des extraits.');
  process.exit(0);
}

// (aucun accent grave ni « dollar accolade » dans les blocs String.raw : ils sont écrits tels quels dans les fichiers)

const PANNEAU_V2 = String.raw`import { useState } from 'react';
import { CheckCircle2, Circle, Lock, ArrowRight, LifeBuoy, ChevronDown, ChevronUp, ChevronRight, RotateCcw } from 'lucide-react';

// Écran des parcours guidés. Il ne connaît ni les données ni les onglets : il affiche ce que le moteur calcule
// et rend la main par onAction(etape), onConfirmer(idEtape) et onReinitialiser(idParcours).
// Avec plusieurs parcours : un seul est déplié (le plus avancé, ou celui que l'on ouvre), les autres tiennent sur une ligne,
// et les parcours terminés sont rangés à part.
const LIBELLES_STATUT: any = { termine: 'Terminé', 'en-cours': 'En cours', 'a-faire': 'À faire', bloque: 'À débloquer' };

function IconeEtape({ statut }: any) {
  if (statut === 'termine') return <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />;
  if (statut === 'bloque') return <Lock className="w-5 h-5 text-slate-500 shrink-0" />;
  return <Circle className={'w-5 h-5 shrink-0 ' + (statut === 'en-cours' ? 'text-indigo-400' : 'text-slate-500')} />;
}

function BlocEtape({ etape, etapes, onAction, onConfirmer, aide, setAide }: any) {
  const bloque = etape.statut === 'bloque';
  const bloquante = bloque ? etapes.find((e: any) => e.id === etape.bloquantes[0]) : null;
  const afficherAide = aide === etape.id;
  let principal: any = null;
  if (bloque && bloquante) {
    principal = {
      texte: "Faire d'abord : " + bloquante.libelle,
      action: () => (bloquante.manuel && !bloquante.cible ? onConfirmer(bloquante.id) : onAction(bloquante))
    };
  } else if (!bloque && etape.manuel && !etape.cible) {
    principal = { texte: etape.bouton, action: () => onConfirmer(etape.id) };
  } else if (!bloque && etape.cible) {
    principal = { texte: etape.bouton, action: () => onAction(etape) };
  }
  return (
    <div className="bg-slate-900/70 border border-indigo-500/30 rounded-xl p-3.5 space-y-2.5">
      <div className="flex items-start gap-2.5">
        <span className="bg-indigo-500/15 text-indigo-300 text-[11px] font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">
          {etape.numero}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white">{etape.libelle}</p>
          <p className="text-xs text-slate-300 mt-0.5">{etape.phrase}</p>
          {etape.detail ? <p className="text-[11px] text-emerald-300 mt-1">{etape.detail}</p> : null}
        </div>
      </div>
      {bloque && etape.raisonBlocage ? (
        <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">{etape.raisonBlocage}</p>
      ) : null}
      {principal ? (
        <button
          type="button"
          onClick={principal.action}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 transition-colors"
        >
          {principal.texte}
          <ArrowRight className="w-4 h-4" />
        </button>
      ) : null}
      {bloque && etape.passageLibre && etape.cible ? (
        <button type="button" onClick={() => onAction(etape)} className="w-full text-xs font-bold text-slate-300 hover:text-white py-1.5">
          Continuer quand même
        </button>
      ) : null}
      <button type="button" onClick={() => setAide(afficherAide ? null : etape.id)} className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1">
        <LifeBuoy className="w-3.5 h-3.5" />
        Besoin d'aide ?
      </button>
      {afficherAide ? <p className="text-[11px] text-slate-300 bg-slate-800 rounded-lg px-2.5 py-2">{etape.secours}</p> : null}
    </div>
  );
}

function CartePrincipale({ ev, focus, setFocus, liste, setListe, aide, setAide, onAction, onConfirmer }: any) {
  const etapes = Array.isArray(ev.etapes) ? ev.etapes : [];
  const choisie = etapes.find((e: any) => e.id === focus[ev.id] && e.statut !== 'termine');
  const active = choisie || etapes.find((e: any) => e.id === ev.courante) || null;
  const ouverte = Boolean(liste[ev.id]);
  return (
    <article className="bg-slate-800/60 border border-slate-700 rounded-2xl p-4 space-y-3">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">{ev.titre}</h3>
          <span className="text-[11px] font-bold text-indigo-300 shrink-0">
            {ev.termines}/{ev.total}
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">{ev.objectif}</p>
        <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden mt-2">
          <div className="h-full bg-indigo-500 transition-all" style={{ width: ev.pourcentage + '%' }} />
        </div>
      </div>
      {active ? <BlocEtape etape={active} etapes={etapes} onAction={onAction} onConfirmer={onConfirmer} aide={aide} setAide={setAide} /> : null}
      <button
        type="button"
        onClick={() => setListe({ ...liste, [ev.id]: !ouverte })}
        className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1"
      >
        {ouverte ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        {ouverte ? 'Masquer les étapes' : 'Voir toutes les étapes'}
      </button>
      {ouverte ? (
        <ol className="space-y-1.5">
          {etapes.map((e: any) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => {
                  setFocus({ ...focus, [ev.id]: e.id });
                  setListe({ ...liste, [ev.id]: false });
                }}
                className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg hover:bg-slate-700/40"
              >
                <IconeEtape statut={e.statut} />
                <span className={'text-xs flex-1 ' + (e.statut === 'termine' ? 'text-slate-400 line-through' : 'text-slate-200')}>
                  {e.numero}. {e.libelle}
                </span>
                <span className="text-[10px] text-slate-500">{LIBELLES_STATUT[e.statut]}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </article>
  );
}

function LigneParcours({ ev, onOuvrir }: any) {
  return (
    <button
      type="button"
      onClick={() => onOuvrir(ev.id)}
      className="w-full flex items-center gap-3 text-left bg-slate-800/40 hover:bg-slate-800/70 border border-slate-700/70 rounded-xl px-3.5 py-3 transition-colors"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white truncate">{ev.titre}</p>
        <p className="text-[11px] text-slate-400 truncate">{ev.objectif}</p>
      </div>
      <span className="text-[11px] font-bold text-indigo-300 shrink-0">
        {ev.termines}/{ev.total}
      </span>
      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
    </button>
  );
}

export default function PanneauParcours({ evaluations, classe, onAction, onConfirmer, onReinitialiser }: any) {
  const [ouvertId, setOuvertId] = useState<string | null>(null);
  const [focus, setFocus] = useState<Record<string, string>>({});
  const [liste, setListe] = useState<Record<string, boolean>>({});
  const [aide, setAide] = useState<string | null>(null);
  const [finisOuverts, setFinisOuverts] = useState(false);

  if (!Array.isArray(evaluations) || evaluations.length === 0) return null;

  const enCours = evaluations.filter((e: any) => !e.complet);
  const finis = evaluations.filter((e: any) => e.complet);
  const parAvancement = [...enCours].sort((a: any, b: any) => b.pourcentage - a.pourcentage);
  const principal = enCours.find((e: any) => e.id === ouvertId) || parAvancement[0] || null;
  const autres = enCours.filter((e: any) => !principal || e.id !== principal.id);
  const finisVisibles = finisOuverts || !principal;

  return (
    <section aria-label="Parcours guidés" className="space-y-3">
      <div className="px-1">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-white">Vos parcours guidés</h2>
          <span className="text-[11px] text-slate-400">Pas à pas, du début au résultat</span>
        </div>
        {classe ? (
          <p className="text-[11px] text-slate-400 mt-0.5">
            Pour la classe « {classe.nom} » · {classe.nbEleves} {classe.nbEleves > 1 ? 'élèves' : 'élève'}
          </p>
        ) : null}
      </div>
      {principal ? (
        <CartePrincipale
          ev={principal}
          focus={focus}
          setFocus={setFocus}
          liste={liste}
          setListe={setListe}
          aide={aide}
          setAide={setAide}
          onAction={onAction}
          onConfirmer={onConfirmer}
        />
      ) : null}
      {autres.length > 0 ? (
        <div className="space-y-2">
          {autres.map((ev: any) => (
            <LigneParcours key={ev.id} ev={ev} onOuvrir={setOuvertId} />
          ))}
        </div>
      ) : null}
      {finis.length > 0 ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setFinisOuverts(!finisVisibles)}
            className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1 px-1"
          >
            {finisVisibles ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Parcours terminés ({finis.length})
          </button>
          {finisVisibles
            ? finis.map((ev: any) => (
                <div key={ev.id} className="flex items-center gap-3 bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-3.5 py-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <p className="text-xs text-slate-300 flex-1 min-w-0 truncate">{ev.titre}</p>
                  {ev.reinitialisable ? (
                    <button
                      type="button"
                      onClick={() => (onReinitialiser ? onReinitialiser(ev.id) : null)}
                      className="text-[11px] font-bold text-emerald-300 flex items-center gap-1 shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Recommencer
                    </button>
                  ) : null}
                </div>
              ))
            : null}
        </div>
      ) : null}
    </section>
  );
}
`;

const TEST_FLUX = String.raw`// Tests des parcours du lot 4. Lancer : node src/parcours/flux.test.js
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
`;

const CORRECTIONS = [
  {
    chemin: 'src/parcours/moteur.js',
    modifications: [
      {
        nom: '(E1) un prérequis absent du parcours est ignoré',
        dejaFait: /ids\.indexOf\(p\) !== -1/,
        ancre: 'return pre.filter((p) => possede(reg, p) && p !== id && !atteint(p, id, new Set()) && !estSatisfaite(p));',
        remplacement: 'return pre.filter((p) => possede(reg, p) && ids.indexOf(p) !== -1 && p !== id && !atteint(p, id, new Set()) && !estSatisfaite(p));'
      },
      {
        nom: '(E2) le moteur indique si un parcours peut être recommencé',
        dejaFait: /reinitialisable:/,
        ancre: 'complet: etapes.length > 0 && termines === etapes.length',
        remplacement: 'complet: etapes.length > 0 && termines === etapes.length,\n    reinitialisable: ids.some((id) => Boolean(reg[id].evenement))'
      }
    ]
  },
  {
    chemin: 'src/parcours/adaptateur.js',
    modifications: [
      {
        nom: '(D1) le contexte porte le nombre de notes et le statut de classe d\'exemple',
        dejaFait: /export function compterNotes/,
        ancre: String.raw`/** Contexte lu par les étapes : { abonnement, classe, scan: { statut } }. */
export function construireContexte({ classes, selectedClassId, trialClassId, abonnement, scanStatus }) {
  return {
    abonnement: typeof abonnement === 'string' ? abonnement : '',
    classe: classeDuParcours({ classes, selectedClassId, trialClassId, isTrial: abonnement === 'demo' }),
    scan: { statut: typeof scanStatus === 'string' ? scanStatus : 'idle' }
  };
}`,
        remplacement: String.raw`/** Nombre de notes réellement saisies pour une classe : notes[classeId][evaluation][matiere][eleve] = { note, perf }. */
export function compterNotes(notes, classeId) {
  const donnees = notes && typeof notes === 'object' ? notes[classeId] : null;
  if (!donnees || typeof donnees !== 'object') return 0;
  let n = 0;
  for (const evaluation of Object.values(donnees)) {
    if (!evaluation || typeof evaluation !== 'object') continue;
    for (const matiere of Object.values(evaluation)) {
      if (!matiere || typeof matiere !== 'object') continue;
      for (const cellule of Object.values(matiere)) {
        if (cellule && typeof cellule === 'object' && cellule.note !== undefined && cellule.note !== null && cellule.note !== '') n += 1;
      }
    }
  }
  return n;
}

/** Contexte lu par les étapes : { abonnement, classe, scan: { statut } }. La classe porte aussi nbNotes et estExemple. */
export function construireContexte({ classes, selectedClassId, trialClassId, abonnement, scanStatus, notes }) {
  const base = classeDuParcours({ classes, selectedClassId, trialClassId, isTrial: abonnement === 'demo' });
  return {
    abonnement: typeof abonnement === 'string' ? abonnement : '',
    classe: base ? { ...base, nbNotes: compterNotes(notes, base.id), estExemple: base.id === trialClassId } : null,
    scan: { statut: typeof scanStatus === 'string' ? scanStatus : 'idle' }
  };
}`
      }
    ]
  },
  {
    chemin: 'src/parcours/catalogue.js',
    modifications: [
      {
        nom: "(K1) étapes « Saisir les notes » et « Exporter » du parcours de saisie",
        dejaFait: /'saisir-notes':/,
        ancre: 'exporter: {',
        remplacement: String.raw`'saisir-notes': {
    libelle: 'Saisir les notes à la voix ou au clavier',
    phrase: "Dans « Saisie Express », choisissez la matière et l'évaluation, puis dictez ou tapez la note de chaque élève.",
    prerequis: ['importer-liste'],
    blocage: 'dur',
    raisonBlocage: "Chargez d'abord la liste de votre classe : la saisie ne s'ouvre que lorsque la classe a des élèves.",
    verifier: (ctx) => Boolean(ctx && ctx.classe && ctx.classe.nbNotes > 0 && !ctx.classe.estExemple),
    evenement: 'note-enregistree',
    detail: (ctx) => {
      const n = ctx && ctx.classe && !ctx.classe.estExemple ? ctx.classe.nbNotes || 0 : 0;
      return n > 0 ? n + (n > 1 ? ' notes enregistrées' : ' note enregistrée') : '';
    },
    bouton: 'Ouvrir la saisie',
    cible: { onglet: 'saisie' },
    secours: "La dictée ne fonctionne pas sur votre navigateur ? Tapez la note au clavier. Une note doit être comprise entre 0 et 20."
  },
  'exporter-notes': {
    libelle: 'Exporter vers EducMaster',
    phrase: 'Vérifiez vos notes, puis exportez le fichier à envoyer sur EducMaster.',
    phraseEssai: 'En mode essai, un seul export gratuit est possible.',
    prerequis: ['saisir-notes'],
    blocage: 'doux',
    raisonBlocage: "Saisissez d'abord vos notes dans « Saisie Express ».",
    evenement: 'export-educmaster',
    bouton: 'Exporter',
    cible: { action: 'exporter-educmaster' },
    secours: "L'export est refusé ? Vérifiez que la bonne classe est sélectionnée et que votre abonnement est actif."
  },
  exporter: {`
      },
      {
        nom: '(K2) parcours « Créer et charger une classe depuis EducMaster », en premier',
        dejaFait: /id: 'classe-educmaster'/,
        ancre: 'export const PARCOURS = [',
        remplacement: String.raw`export const PARCOURS = [
  {
    id: 'classe-educmaster',
    titre: 'Créer et charger une classe depuis EducMaster',
    objectif: 'Créer votre classe et y charger la liste officielle de vos élèves.',
    etapes: ['preparer-liste', 'creer-classe', 'importer-liste']
  },`
      },
      {
        nom: '(K3) parcours « Saisir les notes à la voix ou au clavier », en dernier',
        dejaFait: /id: 'saisie-notes'/,
        ancre: String.raw`etapes: ['preparer-liste', 'creer-classe', 'importer-liste', 'scanner', 'exporter']
  }
];`,
        remplacement: String.raw`etapes: ['preparer-liste', 'creer-classe', 'importer-liste', 'scanner', 'exporter']
  },
  {
    id: 'saisie-notes',
    titre: 'Saisir les notes à la voix ou au clavier',
    objectif: 'Dicter ou taper les notes de chaque élève, puis les exporter vers EducMaster.',
    etapes: ['preparer-liste', 'creer-classe', 'importer-liste', 'saisir-notes', 'exporter-notes']
  }
];`
      }
    ]
  },
  {
    chemin: 'src/parcours/useParcours.js',
    modifications: [
      {
        nom: '(H1) le branchement reçoit les notes',
        dejaFait: /scanStatus, notes, cleStockage/,
        ancre: 'export function useParcours({ classes, selectedClassId, trialClassId, abonnement, scanStatus, cleStockage }) {',
        remplacement: 'export function useParcours({ classes, selectedClassId, trialClassId, abonnement, scanStatus, notes, cleStockage }) {'
      },
      {
        nom: '(H2) le contexte est recalculé quand les notes changent',
        dejaFait: /abonnement, scanStatus, notes \}\)/,
        ancre: String.raw`() => construireContexte({ classes, selectedClassId, trialClassId, abonnement, scanStatus }),
    [classes, selectedClassId, trialClassId, abonnement, scanStatus]`,
        remplacement: String.raw`() => construireContexte({ classes, selectedClassId, trialClassId, abonnement, scanStatus, notes }),
    [classes, selectedClassId, trialClassId, abonnement, scanStatus, notes]`
      }
    ]
  },
  {
    chemin: 'src/parcours/adaptateur.test.js',
    modifications: [
      {
        nom: "(T1) le test de l'adaptateur vise le parcours du scan par son identifiant",
        dejaFait: /find\(\(p\) => p\.id === 'saisie-scan'\)/,
        ancre: 'const parcours = CATALOGUE.parcours[0];',
        remplacement: "const parcours = CATALOGUE.parcours.find((p) => p.id === 'saisie-scan');"
      }
    ]
  },
  {
    chemin: 'src/parcours/fusion.test.js',
    modifications: [
      {
        nom: '(T2) le test de fusion vise le parcours du scan par son identifiant',
        dejaFait: /'class-9'\)\.find\(\(p\) => p\.id === 'saisie-scan'\);/,
        ancre: "const ev = evaluerTous(CATALOGUE, ctx, fusionnerConfirmations(CATALOGUE.parcours, base, 'class-9'), 'class-9')[0];",
        remplacement: "const ev = evaluerTous(CATALOGUE, ctx, fusionnerConfirmations(CATALOGUE.parcours, base, 'class-9'), 'class-9').find((p) => p.id === 'saisie-scan');"
      }
    ]
  },
  {
    chemin: 'src/parcours/moteur.test.js',
    modifications: [
      {
        nom: '(T3) le test « tous les parcours » ne dépend plus du nombre de parcours du catalogue',
        dejaFait: /parcours: \[CATALOGUE\.parcours\.find/,
        ancre: "parcours: [...CATALOGUE.parcours, { id: 'vide', titre: 'Vide', etapes: ['fantome'] }]",
        remplacement: "parcours: [CATALOGUE.parcours.find((p) => p.id === 'saisie-scan'), { id: 'vide', titre: 'Vide', etapes: ['fantome'] }]"
      }
    ]
  },
  {
    chemin: 'src/App.tsx',
    modifications: [
      {
        nom: '(X1) les notes sont transmises au branchement des parcours',
        dejaFait: /scanStatus,\s*notes,\s*cleStockage/,
        ancre: String.raw`scanStatus,
    cleStockage: storageKeyFor(authUser?.uid) + ':parcours'`,
        remplacement: String.raw`scanStatus,
    notes,
    cleStockage: storageKeyFor(authUser?.uid) + ':parcours'`
      },
      {
        nom: "(X2) l'écran affiche la classe visée",
        dejaFait: /classe=\{parcoursGuides\.classeVisee\}/,
        ancre: 'evaluations={parcoursGuides.evaluations}',
        remplacement: 'evaluations={parcoursGuides.evaluations}\n                classe={parcoursGuides.classeVisee}'
      },
      {
        nom: '(X3) événement « note enregistrée » dans Saisie Express',
        facultatif: true,
        dejaFait: /parcoursGuides\.evenement\('note-enregistree'/,
        ancre: String.raw`if (currentSaisieIndex < activeClass.eleves.length - 1) {
      setCurrentSaisieIndex(prev => prev + 1);
    } else {
      triggerNotif("Saisie terminée pour cette classe !", 'success');
    }`,
        remplacement: String.raw`if (finalNote !== undefined) parcoursGuides.evenement('note-enregistree', selectedClassId);
    if (currentSaisieIndex < activeClass.eleves.length - 1) {
      setCurrentSaisieIndex(prev => prev + 1);
    } else {
      triggerNotif("Saisie terminée pour cette classe !", 'success');
    }`
      },
      {
        nom: '(X4) un scan appliqué compte aussi comme notes enregistrées',
        dejaFait: /evenement\('scan-applique', selectedClassId\);\s*parcoursGuides\.evenement\('note-enregistree'/,
        ancre: "parcoursGuides.evenement('scan-applique', selectedClassId);",
        remplacement: "parcoursGuides.evenement('scan-applique', selectedClassId);\n    parcoursGuides.evenement('note-enregistree', selectedClassId);"
      }
    ]
  }
];

const REMPLACEMENTS = [
  {
    chemin: 'src/parcours/PanneauParcours.tsx',
    nom: "(P1) écran à plusieurs parcours : un déplié, les autres sur une ligne, les terminés à part",
    dejaFait: /function LigneParcours/,
    attendu: /export default function PanneauParcours\(\{ evaluations, onAction, onConfirmer, onReinitialiser \}/,
    contenu: PANNEAU_V2
  }
];

const NOUVEAUX = [{ chemin: 'src/parcours/flux.test.js', contenu: TEST_FLUX }];

for (const requis of ['src/parcours/moteur.js', 'src/parcours/catalogue.js', 'src/parcours/adaptateur.js', 'src/parcours/useParcours.js', 'src/parcours/PanneauParcours.tsx', 'src/parcours/activation.js']) {
  if (!fs.existsSync(requis)) {
    console.log(requis + ' est introuvable : les lots précédents (jusqu\'au 3c) doivent être fusionnés avant ce script.');
    process.exit(1);
  }
}

const problemes = [];
const avertissements = [];
const etats = [];
const aEcrire = [];
for (const fichier of CORRECTIONS) {
  if (!fs.existsSync(fichier.chemin)) {
    problemes.push(fichier.chemin + ' est introuvable');
    continue;
  }
  const original = fs.readFileSync(fichier.chemin, 'utf8');
  const crlf = original.includes('\r\n');
  let texte = original;
  for (const m of fichier.modifications) {
    if (m.dejaFait.test(texte)) {
      etats.push(fichier.chemin + ' — ' + m.nom + ' : déjà présent, ignoré');
      continue;
    }
    const n = compter(texte, m.ancre);
    if (n !== 1) {
      const message = fichier.chemin + ' — ' + m.nom + ' : ' + n + " occurrence(s) du repère trouvée(s) au lieu d'une seule";
      if (m.facultatif) avertissements.push(message + ' (facultatif : ignoré)');
      else problemes.push(message);
      continue;
    }
    texte = texte.replace(motif(m.ancre), () => (crlf ? m.remplacement.replace(/\r?\n/g, '\r\n') : m.remplacement));
    etats.push(fichier.chemin + ' — ' + m.nom + ' : à appliquer');
  }
  if (texte !== original) aEcrire.push({ chemin: fichier.chemin, texte });
}
for (const r of REMPLACEMENTS) {
  const actuel = fs.readFileSync(r.chemin, 'utf8');
  if (r.dejaFait.test(actuel)) etats.push(r.chemin + ' — ' + r.nom + ' : déjà présent, ignoré');
  else if (r.attendu.test(actuel)) {
    etats.push(r.chemin + ' — ' + r.nom + ' : à remplacer (copie de l\'ancien dans /tmp/)');
    aEcrire.push({ chemin: r.chemin, texte: r.contenu });
  } else problemes.push(r.chemin + ' — ' + r.nom + " : le fichier actuel n'est pas la version attendue, il n'est pas remplacé");
}

const aCreer = [];
for (const f of NOUVEAUX) {
  if (fs.existsSync(f.chemin)) etats.push(f.chemin + ' existe déjà : non modifié.');
  else aCreer.push(f);
}

etats.forEach((e) => console.log(' - ' + e));
aCreer.forEach((f) => console.log(' + fichier à créer : ' + f.chemin + ' (' + f.contenu.length + ' caractères)'));
avertissements.forEach((a) => console.log(' ! ' + a));

if (problemes.length > 0) {
  console.log('AUCUNE MODIFICATION ÉCRITE. Points à vérifier :');
  problemes.forEach((p) => console.log(' - ' + p));
  process.exit(1);
}
if (aEcrire.length === 0 && aCreer.length === 0) {
  console.log('RIEN À FAIRE : tout est déjà en place.');
  process.exit(0);
}
if (SEULEMENT_VERIFIER) {
  console.log('VÉRIFICATION RÉUSSIE : ' + aEcrire.length + ' fichier(s) à modifier et ' + aCreer.length + " à créer. Rien n'a été écrit.");
  process.exit(0);
}
aEcrire.forEach((f) => {
  fs.copyFileSync(f.chemin, '/tmp/' + f.chemin.replace(/[\\/]/g, '_') + '.avant-lot4');
  fs.writeFileSync(f.chemin, f.texte);
});
aCreer.forEach((f) => fs.writeFileSync(f.chemin, f.contenu));
console.log('OK : ' + aEcrire.length + ' fichier(s) modifié(s), ' + aCreer.length + ' fichier(s) créé(s). Copies des originaux dans /tmp/.');