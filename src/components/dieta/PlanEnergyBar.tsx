import type { CSSProperties } from "react";
import { fmtNumber } from "../../lib/format";
import { partLabel, type PlanEnergy } from "../../lib/plan-energy";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import "./PlanEnergyBar.css";

/**
 * O dia da dieta na escala do gasto: cada refeição é um pedaço que se toca, o traço é a meta e o que sobra até o fim é
 * o que a pessoa gasta a mais do que come.
 */
export function PlanEnergyBar({ energy, picked, onPick }: { energy: PlanEnergy; picked: number | null; onPick: (index: number | null) => void }) {
  const { parts, goal, spent, scale } = energy;
  return (
    <div className="plan-bar" data-testid="plan-energy-bar">
      <div className="plan-bar-track" role="group" aria-label="Calorias de cada refeição">
        {parts.map((part, order) => (
          <button
            key={part.index}
            type="button"
            className="plan-bar-part"
            aria-pressed={picked === part.index}
            aria-label={partLabel(part)}
            style={{ width: `${(part.calories / scale) * 100}%`, "--i": order } as CSSProperties}
            onClick={() => onPick(picked === part.index ? null : part.index)}
          >
            {part.art && <FoodArt art={part.art} />}
          </button>
        ))}
        <i className="plan-bar-goal" aria-hidden="true" style={{ left: `${(goal / scale) * 100}%` }} />
      </div>
      {spent !== null && (
        <p className="plan-bar-spent">
          <Phosphor name="fireSimple" size={18} />
          gasto {fmtNumber(spent)} kcal
        </p>
      )}
    </div>
  );
}
