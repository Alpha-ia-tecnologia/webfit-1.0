import { useId, useState, type ReactNode } from "react";
import { Ban, ChefHat, Info, Leaf, Sparkles, Stethoscope, Target } from "../icons";
import { macroShare } from "../../lib/diary-day";
import type { DietChip } from "../../lib/diet";
import { fmtNumber } from "../../lib/format";
import { partLine, type PlanEnergy } from "../../lib/plan-energy";
import { MacroBar } from "../meal/MacroBar";
import { CountUp } from "../Metric";
import { PlanEnergyBar } from "./PlanEnergyBar";

const CHIP_ICON: Record<DietChip["kind"], typeof Target> = {
  goal: Target,
  allergy: Ban,
  pattern: Leaf,
  time: ChefHat,
  professional: Stethoscope,
};
/** "30 min para cozinhar" → "30 min" visível; o resto só para leitores de tela. */
const TIME_TAIL = " para cozinhar";

/** Metas do dia (dailyTargets): kcal e macros em gramas. */
export interface DayGoal {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

const MACROS = [
  { key: "protein", name: "Proteínas" },
  { key: "carbs", name: "Carboidratos" },
  { key: "fat", name: "Gorduras" },
] as const;

type Props = {
  hasPlan: boolean;
  /** "hoje", "ontem", "há 3 dias" (data do plano). */
  updatedAt: string | null;
  /** Metas do dia; null no perfil sensível (sem números nem barra). */
  goal: DayGoal | null;
  hideCalories: boolean;
  /** A parte de cada refeição no gasto do dia; null sem conta confiável ou sem calorias à mostra. */
  energy: PlanEnergy | null;
  chips: readonly DietChip[];
  /** Linha "2 de 5 refeições hoje" com os horários (só com plano estruturado de hoje). */
  progress: ReactNode;
  /** Conteúdo do (i) "Sobre esta dieta": resumo, nota dos horários e o aviso educativo. */
  about: ReactNode;
  /** Avisos (consentimento, agente) e, sem plano, os botões de gerar. */
  children?: ReactNode;
};

/**
 * Cabeçalho do dia da dieta: quem fez e quando, a meta do dia em número grande com a barra dos macros,
 * o que ela considera e a linha "2 de 5 refeições hoje".
 * Números só das metas (dailyTargets) e do diário; nada com calorias ocultas nem no perfil sensível.
 */
export function PlanDayHeader({
  hasPlan,
  updatedAt,
  goal,
  hideCalories,
  energy,
  chips,
  progress,
  about,
  children,
}: Props) {
  const [isInfoOpen, setInfoOpen] = useState(false);
  /** Refeição tocada na barra: o número grande passa a ser o dela. */
  const [pickedIndex, setPicked] = useState<number | null>(null);
  const picked = energy?.parts.find((part) => part.index === pickedIndex) ?? null;
  const infoId = useId();
  const titleId = useId();
  const grams = goal && goal.protein !== null && goal.carbs !== null && goal.fat !== null
    ? { protein: goal.protein, carbs: goal.carbs, fat: goal.fat }
    : null;
  const share = grams ? macroShare(grams) : null;
  const kcal = goal && !hideCalories ? goal.calories : null;
  const hasGoal = kcal !== null || grams !== null;
  return (
    <section className="card plan-day" aria-labelledby={titleId}>
      <div className="plan-day-top">
        {hasPlan && (
          <>
            <span className="plan-day-badge">
              <Sparkles size={14} aria-hidden="true" />
              Feita pelo seu agente
            </span>
            {updatedAt && <span className="plan-day-updated">· atualizada {updatedAt}</span>}
          </>
        )}
        <button
          type="button"
          className="plan-day-info"
          aria-label="Sobre esta dieta"
          aria-expanded={isInfoOpen}
          aria-controls={infoId}
          onClick={() => setInfoOpen(!isInfoOpen)}
        >
          <Info size={20} aria-hidden="true" />
        </button>
      </div>
      <h2 id={titleId} className={hasPlan ? "sr-only" : "plan-day-title"}>
        {hasPlan ? "Seu plano de refeições" : "Um plano que considera você"}
      </h2>
      {!hasPlan && (
        <div className="plan-day-lede">Refeições, porções e trocas a partir da sua anamnese.</div>
      )}
      <div id={infoId} className="diet-info" hidden={!isInfoOpen}>
        {about}
      </div>
      {hasPlan && hasGoal && (
        <div className="plan-day-goal">
          <div className="plan-day-goal-text">
            {kcal !== null ? (
              <div className="plan-day-kcal">
                <strong>
                  <CountUp value={picked?.calories ?? kcal} />
                </strong>
                <span>kcal</span>
                {/* Linha própria: trocar de refeição não empurra a barra. */}
                <p>{picked ? partLine(picked) : "meta do dia"}</p>
              </div>
            ) : (
              <div className="plan-day-kcal is-label">Sua meta do dia</div>
            )}
            {energy && kcal !== null && <PlanEnergyBar energy={energy} picked={pickedIndex} onPick={setPicked} />}
            {share && <MacroBar share={share} size="lg" label={`Proteínas: ${share.protein}% da meta do dia`} />}
            {grams && (
              <ul className="plan-day-macros" aria-label="Macronutrientes do dia">
                {MACROS.map((m) => (
                  <li key={m.key}>
                    <i className={`is-${m.key}`} aria-hidden="true" />
                    {m.name} {fmtNumber(grams[m.key])} g
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      <ul className="diet-chips" aria-label="Personalização da dieta">
        {chips.map(({ kind, label }) => {
          const Icon = CHIP_ICON[kind];
          const isTime = kind === "time" && label.endsWith(TIME_TAIL);
          return (
            <li key={kind} className={`diet-chip ${kind}`}>
              <Icon size={16} aria-hidden="true" />
              {isTime ? label.slice(0, -TIME_TAIL.length) : label}
              {isTime && <span className="sr-only">{TIME_TAIL}</span>}
            </li>
          );
        })}
      </ul>
      {progress && <div className="plan-day-rule">{progress}</div>}
      {children}
    </section>
  );
}
