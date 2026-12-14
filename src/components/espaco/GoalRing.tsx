import { useRef, useState } from "react";
import { useApp } from "../../lib/context";
import { goalsFor, type ManualGoals } from "../../lib/domain";
import { fmtNumber } from "../../lib/format";
import { MACRO_ART } from "../../lib/food-art";
import { gramsOf, MACRO_MIN_PCT, splitOf, type MacroSplit } from "../../lib/goal-editor";
import { goalReasonAction } from "../../lib/goal-reason";
import { tapFeedback } from "../../lib/haptics";
import {
  calorieGoals,
  dragRing,
  moveRing,
  RING,
  RING_MACROS,
  ringHandleText,
  ringKnobs,
  ringSlices,
  splitGoals,
  type MacroRing,
  type RingHandle,
} from "../../lib/macro-ring";
import { sectionIndexOf } from "../../lib/profile-summary";
import { canAdjustGoals, goalSteppers } from "../../lib/space";
import { calorieSpeech } from "../../lib/space-face";
import { dragProps, sliderKeys } from "../drag";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import { GoalsHowSheet } from "./GoalsHowSheet";
import { GoalsSheet } from "./GoalsSheet";

const HANDLES: readonly RingHandle[] = [0, 1, 2];
const CALORIE_STEP = 25;
const MACRO_NAME: Record<keyof MacroSplit, string> = { protein: "Proteína", carbs: "Carboidratos", fat: "Gorduras" };

/**
 * As metas num anel que se puxa: cada alça passa energia de um macronutriente para o outro e as gramas acompanham; − e
 * + mudam a energia. Com as calorias ocultas ficam só as gramas. Sem meta estimada, ou em perfil sensível, o anel dá
 * lugar ao aviso calmo e ao que um profissional informou.
 */
export function GoalRing({
  draft,
  onChange,
  onSave,
}: {
  draft: Partial<ManualGoals>;
  onChange: (goals: Partial<ManualGoals>, isHeld?: boolean) => void;
  onSave: () => void;
}) {
  const { state, openAnamneseSection } = useApp();
  const svg = useRef<SVGSVGElement>(null);
  const isDragging = useRef(false);
  const [ring, setRing] = useState<MacroRing | null>(null);
  const [sheet, setSheet] = useState<"how" | "edit" | null>(null);
  const saved = state.profile!;
  const profile = { ...saved, ...draft };
  const goals = goalsFor(profile);
  const hide = profile.hideCalories;
  const canAdjust = canAdjustGoals(profile);
  const { calories } = goals;
  const own = ring && calories !== null ? gramsOf(calories, ring.split) : null;
  // As porcentagens escolhidas no anel valem enquanto baterem com as gramas; senão, saem das metas.
  const split = own && RING_MACROS.every((key) => own[key] === goals[key]) ? ring!.split : splitOf(goals);
  const edit = () => {
    if (canAdjust) return setSheet("edit");
    openAnamneseSection(Math.max(0, sectionIndexOf("eatingDisorder")));
  };
  const grams = RING_MACROS.map((key) => ({ key, value: goals[key] }));
  const macros = grams.some((m) => m.value !== null) && (
    <ul className="ring-macros">
      {grams.map(({ key, value }) => (
        <li key={key}>
          <FoodArt art={MACRO_ART[key]} isIdle={value === null} />
          <span className="sr-only">{MACRO_NAME[key]}:</span>
          <strong>{value === null ? "—" : `${fmtNumber(value)} g`}</strong>
          {split && canAdjust && !hide && <small>{split[key]}%</small>}
        </li>
      ))}
    </ul>
  );
  const sheets = (
    <>
      {sheet === "how" && <GoalsHowSheet onClose={() => setSheet(null)} />}
      {sheet === "edit" && <GoalsSheet onClose={() => setSheet(null)} />}
    </>
  );
  if (calories === null || split === null || !canAdjust) {
    return (
      <section className="ring-calm" aria-label="Suas metas">
        {goals.reason && <p>{goals.reason}</p>}
        {calories !== null && !hide && (
          <p className="ring-calm-kcal">
            <strong>{fmtNumber(calories)}</strong> kcal por dia
          </p>
        )}
        {macros}
        <button type="button" className="link-btn" onClick={edit}>
          {goalReasonAction(goals) ?? (canAdjust ? "Editar metas" : "Ver minhas respostas")}
        </button>
        {sheets}
      </section>
    );
  }
  const shown: MacroRing = { split, start: ring?.start ?? 0 };
  const knobs = ringKnobs(shown);
  const limits = goalSteppers(profile).find((s) => s.field === "manualCalories")?.config;
  const put = (next: MacroRing, isHeld: boolean) => {
    if (RING_MACROS.every((key) => next.split[key] === split[key])) return;
    tapFeedback();
    setRing(next);
    onChange(splitGoals(calories, next.split), isHeld);
  };
  const addCalories = (delta: number) => {
    if (!limits) return;
    const next = Math.min(limits.max, Math.max(limits.min, calories + delta));
    if (next === calories) return;
    tapFeedback();
    onChange(calorieGoals(profile, next));
  };
  return (
    <section className="ring-goals" aria-label="Suas metas">
      {goals.reason && <p className="ring-note">{goals.reason}</p>}
      <div className="goal-ring">
        <svg ref={svg} viewBox={`0 0 ${RING.size} ${RING.size}`}>
          {ringSlices(shown).map(({ key, d }) => (
            <path key={key} className={`ring-slice is-${key}`} d={d} strokeWidth={RING.stroke} />
          ))}
          {HANDLES.map((handle) => {
            const before = RING_MACROS[handle];
            const after = RING_MACROS[(handle + 1) % RING_MACROS.length]!;
            const { label, text } = ringHandleText(
              shown,
              handle,
              { protein: goals.protein ?? 0, carbs: goals.carbs ?? 0, fat: goals.fat ?? 0 },
              hide,
            );
            const move = (steps: number) =>
              put(moveRing(shown, handle, Number.isFinite(steps) ? steps : Math.sign(steps) * 100), false);
            return (
              <g
                key={handle}
                className="ring-knob"
                transform={`translate(${knobs[handle]!.x} ${knobs[handle]!.y})`}
                role="slider"
                tabIndex={0}
                aria-label={label}
                aria-valuemin={MACRO_MIN_PCT}
                aria-valuemax={split[before] + split[after] - MACRO_MIN_PCT}
                aria-valuenow={split[before]}
                aria-valuetext={text}
                {...dragProps({
                  onMove: (e) => {
                    if (e.type === "pointerdown" || !svg.current) return;
                    isDragging.current = true;
                    const box = svg.current.getBoundingClientRect();
                    put(
                      dragRing(shown, handle, e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2),
                      true,
                    );
                  },
                  onEnd: () => {
                    if (isDragging.current) onSave();
                    isDragging.current = false;
                  },
                })}
                onKeyDown={sliderKeys(move)}
              >
                <circle className="ring-hit" r="28" />
                <circle className="ring-grip" r="15" />
                <path d="M-4-5v10M4-5v10" />
              </g>
            );
          })}
        </svg>
        <div className="ring-center">
          {hide ? (
            <Phosphor name="forkKnife" size={56} />
          ) : (
            <>
              <output aria-label={calorieSpeech(calories)}>{fmtNumber(calories)}</output>
              kcal por dia
              <div>
                <button type="button" aria-label={`Menos ${CALORIE_STEP} kcal`} onClick={() => addCalories(-CALORIE_STEP)}>
                  <Phosphor name="minus" size={24} />
                </button>
                <button type="button" aria-label={`Mais ${CALORIE_STEP} kcal`} onClick={() => addCalories(CALORIE_STEP)}>
                  <Phosphor name="plus" size={24} />
                </button>
              </div>
            </>
          )}
        </div>
        <button type="button" className="ring-corner is-how" aria-label="Como calculamos?" aria-haspopup="dialog" onClick={() => setSheet("how")}>
          <Phosphor name="info" size={26} />
        </button>
        <button type="button" className="ring-corner is-edit" aria-label="Editar metas" aria-haspopup="dialog" onClick={edit}>
          <Phosphor name="pencilSimple" size={26} />
        </button>
      </div>
      {macros}
      {sheets}
    </section>
  );
}
