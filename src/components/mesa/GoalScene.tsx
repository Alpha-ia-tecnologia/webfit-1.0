import type { Profile } from "../../types";
import { fmtNumber } from "../../lib/format";
import { dialShare, goalFoods, rimDash, TABLE_PLATE, type GoalRim } from "../../lib/one-table";
import { FoodArt } from "../FoodArt";
import { PlateRim } from "./MealPlate";
import { RimKnob } from "./RimKnob";

const percent = (n: number) => `${(n / TABLE_PLATE.size) * 100}%`;

/** A meta do dia na borda do mesmo prato: girar muda as calorias, e as gramas de cada macro acompanham. */
export function GoalScene({
  profile,
  today,
  rim,
  value,
  text,
  onChange,
}: {
  profile: Profile;
  today: string;
  rim: GoalRim;
  value: number;
  text: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="one-plate is-goal" data-morph data-metric="calories">
      <PlateRim dash={rimDash(dialShare(value, rim))} />
      {goalFoods(profile, value, today).map(({ art, grams, name, x, y }) => (
        <p key={art} className="goal-food" style={{ left: percent(x), top: percent(y) }}>
          <FoodArt art={art} />
          <span>
            {fmtNumber(grams)} g<span className="sr-only"> de {name}</span>
          </span>
        </p>
      ))}
      <p className="plate-core">
        <strong>{fmtNumber(value)}</strong>
        <span>kcal</span>
      </p>
      {rim.isFree && (
        <RimKnob value={value} range={rim} label="Meta de calorias" text={`${fmtNumber(value)} kcal. ${text}`} onChange={onChange} />
      )}
    </div>
  );
}
