import { useState, type CSSProperties } from "react";
import { useApp } from "../../lib/context";
import { stageDishes, stageWhen } from "../../lib/evolution-stage";
import { fmtNumber } from "../../lib/format";
import { tapFeedback } from "../../lib/haptics";
import { tableAt } from "../../lib/plate";
import { localTime } from "../../lib/domain";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";

/**
 * O que foi comido no dia escolhido no gráfico: um prato por refeição, sobre o pano do Hoje. Tocar num prato mostra
 * quanto ele teve; a seta abre esse dia no Diário.
 */
export function DayTable({ date, today }: { date: string; today: string }) {
  const { state, setDate, navigate } = useApp();
  const [chosen, setChosen] = useState<string | null>(null);
  const hideCalories = state.profile?.hideCalories === true;
  const dishes = stageDishes(state, date, { hideCalories });
  const dish = dishes.find((d) => d.category === chosen) ?? null;
  const when = stageWhen({ from: date, to: date }, today);
  const open = () => {
    setDate(date);
    navigate("diario");
  };
  return (
    <section
      className="day-table"
      data-table={tableAt(localTime())}
      aria-label={`Pratos de ${when}`}
      style={{ "--dishes": dishes.length } as CSSProperties}
    >
      <div className="day-dishes">
        {dishes.map((item) => (
          <button
            key={item.category}
            type="button"
            className="day-dish"
            aria-pressed={item === dish}
            aria-label={item.spoken}
            onClick={() => {
              tapFeedback();
              setChosen(item === dish ? null : item.category);
            }}
          >
            <span data-count={item.arts.length}>
              {item.arts.map((art) => (
                <FoodArt key={`${date}-${art}`} art={art} />
              ))}
            </span>
          </button>
        ))}
      </div>
      {dish && (
        <div className="day-dish-info">
          <span>{dish.category}</span>
          {!dish.isEmpty && !hideCalories && <strong>{fmtNumber(dish.calories)} kcal</strong>}
          <button type="button" aria-label={`Abrir ${when} no Diário`} onClick={open}>
            <Phosphor name={dish.isEmpty ? "plus" : "arrowRight"} size={22} />
          </button>
        </div>
      )}
    </section>
  );
}
