import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { PlateMetric, PlateReadout } from "../../lib/day-plate";
import { foodArt, slotArt } from "../../lib/food-art";
import { friendlyName } from "../../lib/food-search";
import { fmtNumber } from "../../lib/format";
import { tapFeedback } from "../../lib/haptics";
import { dayRimDash, dialShare, foodGrow, foodSpots, plateUnit, portionParts, rimDash, TABLE_PLATE } from "../../lib/one-table";
import type { OneTable } from "../../lib/use-table";
import type { ChatAskItem } from "../../types";
import { FoodArt } from "../FoodArt";
import { CountUp } from "../Metric";
import { Phosphor } from "../icons";
import { RimKnob } from "./RimKnob";
import { arriveFrom } from "./motion";

const { size, center, rim, rimWidth } = TABLE_PLATE;
const RIM = { cx: center, cy: center, r: rim, strokeWidth: rimWidth };
const percent = (n: number) => `${(n / size) * 100}%`;

/** De onde um alimento que acabou de chegar saiu na tela; undefined quando ele já estava no prato. */
export type OriginOf = (foodId: string) => DOMRect | undefined;

export function PlateRim({ dash }: { dash: string | null }) {
  return (
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle className="plate-rim-track" {...RIM} />
      {dash !== null && <circle className="plate-rim-value" {...RIM} strokeDasharray={dash} transform={`rotate(-90 ${center} ${center})`} />}
      <circle className="plate-well" cx={center} cy={center} r={TABLE_PLATE.well} />
    </svg>
  );
}

function PlateFood({
  item,
  index,
  spot,
  grow,
  isPicked,
  originOf,
  onSelect,
  onRemove,
  category,
}: {
  item: ChatAskItem;
  index: number;
  spot: { x: number; y: number };
  grow: number;
  isPicked: boolean;
  originOf: OriginOf;
  category: string;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const from = originOf(item.food.id);
    if (from && element.current) arriveFrom(element.current, from, index * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao chegar
  }, []);
  const name = friendlyName(item.food.name).label;
  return (
    <div
      ref={element}
      className="plate-food"
      data-picked={isPicked}
      style={{ left: percent(spot.x), top: percent(spot.y), "--grow": grow } as CSSProperties}
    >
      <button type="button" aria-pressed={isPicked} aria-label={`${name}, ${portionParts(item).spoken}`} onClick={onSelect}>
        <FoodArt art={foodArt(item.food) ?? slotArt(category)} />
      </button>
      {isPicked && (
        <button type="button" className={spot.x < center ? "plate-food-out is-left" : "plate-food-out"} aria-label={`Tirar ${name}`} onClick={onRemove}>
          <span>
            <Phosphor name="x" size={15} />
          </span>
        </button>
      )}
    </div>
  );
}

/**
 * O prato da mesa. Vazio, mostra como vai o dia e troca de assunto ao toque; com comida, a borda gira para mudar a
 * porção do alimento escolhido. Apagado, é o que o plano traz para agora, à espera do "sim".
 */
export function MealPlate({
  table,
  metric,
  readout,
  originOf,
  isCalled,
  onNextMetric,
}: {
  table: OneTable;
  metric: PlateMetric;
  readout: PlateReadout;
  originOf: OriginOf;
  /** O agente acabou de falar da comida: o prato dá um pulinho. */
  isCalled: boolean;
  onNextMetric: () => void;
}) {
  const { items, selected, isGhost, isOpen } = table;
  const item = items[selected];
  if (!isOpen)
    return (
      <div className="one-plate" data-morph data-metric={metric}>
        <PlateRim dash={readout.percent ? dayRimDash(readout.percent) : null} />
        <button
          type="button"
          className="plate-core is-day"
          aria-label={`${readout.spoken}. Trocar o que o prato mostra`}
          onClick={() => {
            tapFeedback();
            onNextMetric();
          }}
        >
          {readout.lead && <span>{readout.lead}</span>}
          <strong className={readout.word ? "is-word" : undefined}>{readout.word ?? <CountUp value={readout.number ?? 0} />}</strong>
          <span className="plate-unit">
            <Phosphor name={METRIC_ICON[metric]} size={20} />
            {readout.word ? readout.caption[0] : METRIC_WORD[metric]}
          </span>
        </button>
      </div>
    );
  const dial = item && table.dialOf(item);
  const value = item && dial ? Math.round((item.grams / dial.gramsPer) * 100) / 100 : 0;
  const parts = item && portionParts(item);
  const spots = foodSpots(items.length);
  const name = item && friendlyName(item.food.name).label;
  return (
    <div className="one-plate is-meal" data-morph data-ghost={isGhost || undefined} data-called={isCalled || undefined} data-metric="calories">
      <PlateRim dash={dial ? rimDash(dialShare(value, dial)) : null} />
      <div className="plate-foods" role="group" aria-label={`${table.category} no prato`}>
        {items.map((food, index) => {
          const range = table.dialOf(food);
          return (
            <PlateFood
              key={food.food.id}
              item={food}
              index={index}
              spot={spots[index]!}
              grow={foodGrow(dialShare(food.grams / range.gramsPer, range), items.length)}
              isPicked={index === selected}
              originOf={originOf}
              category={table.category}
              onSelect={() => {
                tapFeedback();
                table.select(index);
              }}
              onRemove={() => table.remove(index)}
            />
          );
        })}
      </div>
      {item && dial && parts && (
        <>
          <p className={items.length === 1 ? "plate-portion is-low" : "plate-portion"} aria-hidden="true">
            <strong>{parts.number}</strong>
            {plateUnit(parts.unit, items.length)}
          </p>
          <RimKnob
            value={value}
            range={dial}
            label={`Porção de ${name}`}
            text={`${parts.spoken}, ${fmtNumber(item.grams)} g`}
            onChange={table.turn}
            onRelease={table.settle}
          />
        </>
      )}
    </div>
  );
}
const METRIC_ICON = { calories: "fireSimple", meals: "forkKnife", protein: "egg", carbs: "grains", fat: "acorn" } as const;
const METRIC_WORD: Record<PlateMetric, string> = {
  calories: "kcal",
  meals: "refeições",
  protein: "g de proteína",
  carbs: "g de carboidrato",
  fat: "g de gordura",
};
