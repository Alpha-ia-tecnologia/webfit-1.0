import { useState } from "react";
import { useApp } from "../../lib/context";
import { activityFactors, ageAt, goalsFor } from "../../lib/domain";
import { fmtKg, fmtNumber } from "../../lib/format";
import { AUTO_GOALS, canAdjustGoals, commitManualGoals, goalOrigin, goalRuler, hasManualGoals } from "../../lib/space";
import { Phosphor } from "../icons";
import { Modal } from "../UI";

const at = (value: number, min: number, max: number) => (max === min ? 50 : ((value - min) / (max - min)) * 100);

/** "Como calculamos?": a régua do repouso ao gasto com a meta no meio, a equação e a volta ao automático. */
export function GoalsHowSheet({ onClose }: { onClose: () => void }) {
  const { state, commit } = useApp();
  const [busy, setBusy] = useState(false);
  const p = state.profile!;
  const goals = goalsFor(p);
  const hide = p.hideCalories;
  const ruler = hide || goals.reason ? null : goalRuler(goals);
  const min = ruler ? Math.min(ruler.basal, ruler.target) : 0;
  const max = ruler ? Math.max(ruler.expenditure, ruler.target) : 0;
  const stops = ruler
    ? [
        { key: "basal", label: "Basal", value: ruler.basal },
        { key: "meta", label: "Meta", value: ruler.target },
        { key: "gasto", label: "Gasto", value: ruler.expenditure },
      ]
    : [];
  const reset = async () => {
    setBusy(true);
    const saved = await commitManualGoals(commit, AUTO_GOALS, "Metas de volta ao automático.");
    setBusy(false);
    if (saved) onClose();
  };
  return (
    <Modal title="Como calculamos?" onClose={onClose} className="goals-how-sheet">
      {ruler && (
        <>
          <div className="goal-ruler" aria-hidden="true">
            <span className="goal-ruler-track" />
            {stops.map((stop) => (
              <span key={stop.key} className={`goal-ruler-stop ${stop.key}`} style={{ left: `${at(stop.value, min, max)}%` }}>
                <b>{fmtNumber(stop.value)}</b>
                {stop.label}
              </span>
            ))}
          </div>
          <p className="sr-only">
            Basal {fmtNumber(ruler.basal)} kcal, meta {fmtNumber(ruler.target)} kcal, gasto estimado{" "}
            {fmtNumber(ruler.expenditure)} kcal por dia.
          </p>
        </>
      )}
      <p className="goals-how-origin">
        <span>{goalOrigin(p, goals).label}</span>
        {goals.source}.
      </p>
      {ruler && (
        <p>
          {/* Números do corpo ocultos (ESPACO-13): a equação sem peso nem altura. */}
          {p.hideBodyNumbers ? (
            <>Mifflin–St Jeor com seu peso, altura, idade e sexo = {fmtNumber(ruler.basal)} kcal.</>
          ) : (
            <>
              Mifflin–St Jeor: 10 × {fmtKg(p.weight)} + 6,25 × {p.height} cm − 5 × {ageAt(p.birthDate)} anos{" "}
              {p.sex === "masculino" ? "+ 5" : "− 161"} = {fmtNumber(ruler.basal)} kcal.
            </>
          )}{" "}
          Gasto: {fmtNumber(ruler.basal)} × {fmtNumber(activityFactors[p.activityLevel], 3)} = {fmtNumber(ruler.expenditure)}{" "}
          kcal, pelo seu nível de atividade.
        </p>
      )}
      {ruler && goals.note && <p>{goals.note}</p>}
      <p>
        A água é você quem define.{" "}
        <a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">
          Referência da equação
        </a>
      </p>
      {hasManualGoals(p) && canAdjustGoals(p) && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void reset()}>
          <Phosphor name="arrowCounterClockwise" size={20} />
          Voltar ao automático
        </button>
      )}
    </Modal>
  );
}
