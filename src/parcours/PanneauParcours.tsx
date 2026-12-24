import { useState } from 'react';
import { CheckCircle2, Circle, Lock, ArrowRight, LifeBuoy, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';

// Écran des parcours guidés. Il ne connaît ni les données ni les onglets : il affiche ce que le moteur calcule
// et rend la main par onAction(etape), onConfirmer(idEtape) et onReinitialiser(idParcours).
const LIBELLES_STATUT = { termine: 'Terminé', 'en-cours': 'En cours', 'a-faire': 'À faire', bloque: 'À débloquer' };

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

export default function PanneauParcours({ evaluations, onAction, onConfirmer, onReinitialiser }: any) {
  const [focus, setFocus] = useState<Record<string, string>>({});
  const [liste, setListe] = useState<Record<string, boolean>>({});
  const [aide, setAide] = useState<string | null>(null);

  if (!Array.isArray(evaluations) || evaluations.length === 0) return null;

  return (
    <section aria-label="Parcours guidés" className="space-y-3">
      <div className="flex items-center gap-2 px-1">
        <h2 className="text-sm font-bold text-white">Vos parcours guidés</h2>
        <span className="text-[11px] text-slate-400">Pas à pas, du début au résultat</span>
      </div>
      {evaluations.map((ev: any) => {
        const etapes = Array.isArray(ev.etapes) ? ev.etapes : [];
        const choisie = etapes.find((e: any) => e.id === focus[ev.id] && e.statut !== 'termine');
        const active = choisie || etapes.find((e: any) => e.id === ev.courante) || null;
        const ouverte = Boolean(liste[ev.id]);
        return (
          <article key={ev.id} className="bg-slate-800/60 border border-slate-700 rounded-2xl p-4 space-y-3">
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
            {ev.complet ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 space-y-2">
                <p className="text-sm font-bold text-emerald-300">Parcours terminé, bravo !</p>
                <p className="text-xs text-slate-300">Toutes les étapes sont faites. Vous pouvez recommencer pour une autre évaluation.</p>
                <button
                  type="button"
                  onClick={() => (onReinitialiser ? onReinitialiser(ev.id) : null)}
                  className="text-xs font-bold text-emerald-300 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Recommencer
                </button>
              </div>
            ) : active ? (
              <BlocEtape etape={active} etapes={etapes} onAction={onAction} onConfirmer={onConfirmer} aide={aide} setAide={setAide} />
            ) : null}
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
                      <span className="text-[10px] text-slate-500">{(LIBELLES_STATUT as any)[e.statut]}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : null}
          </article>
        );
      })}
    </section>
  );
}
