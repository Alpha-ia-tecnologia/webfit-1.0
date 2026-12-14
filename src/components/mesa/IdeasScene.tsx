import { useRef, useState, type KeyboardEvent } from "react";
import { fmtNumber } from "../../lib/format";
import type { TableIdea } from "../../lib/one-table";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import { isStill } from "./motion";

/** Pratos que se passam para o lado; tocar no do meio vira e mostra os números. */
export function IdeasScene({
  ideas,
  selected,
  showsCalories,
  showsProtein,
  onSelect,
}: {
  ideas: readonly TableIdea[];
  selected: number;
  showsCalories: boolean;
  showsProtein: boolean;
  onSelect: (index: number) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [turned, setTurned] = useState<string | null>(null);
  const dishWidth = () => (row.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 264;
  const goTo = (index: number) => {
    const to = Math.max(0, Math.min(ideas.length - 1, index));
    row.current?.scrollTo({ left: to * dishWidth(), behavior: isStill() ? "auto" : "smooth" });
  };
  const walk = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    goTo(selected + step);
  };
  const canTurn = showsCalories || showsProtein;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- as setas só repetem a rolagem; cada prato é um botão
    <div
      ref={row}
      className="ideas-scene"
      onKeyDown={walk}
      onScroll={() => {
        const next = Math.max(0, Math.min(ideas.length - 1, Math.round(row.current!.scrollLeft / dishWidth())));
        if (next !== selected) onSelect(next);
      }}
    >
      {ideas.map((idea, i) => (
        <button
          key={idea.key}
          type="button"
          aria-pressed={turned === idea.key}
          aria-label={[idea.name, showsCalories && `${fmtNumber(idea.kcal)} kcal`, showsProtein && `${fmtNumber(idea.protein)} g de proteína`]
            .filter(Boolean)
            .join(", ")}
          onClick={() => (i !== selected ? goTo(i) : canTurn && setTurned(turned === idea.key ? null : idea.key))}
        >
          <span className="idea-dish" data-morph={i === selected || undefined}>
            <span className="idea-front">
              {idea.arts.map((art) => (
                <FoodArt key={art} art={art} />
              ))}
            </span>
            <span className="idea-back">
              {showsCalories && (
                <span>
                  <Phosphor name="fireSimple" size={26} />
                  {fmtNumber(idea.kcal)}
                </span>
              )}
              {showsProtein && (
                <span>
                  <Phosphor name="egg" size={26} />
                  {fmtNumber(idea.protein)} g
                </span>
              )}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
