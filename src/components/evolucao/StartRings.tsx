import { arcDash } from "../../lib/charts";
import type { PhosphorName } from "../../design/phosphor";
import type { StartItem } from "../../lib/evolution";
import { Phosphor } from "../icons";

const RADIUS = 27;
const ICONS: Record<StartItem["key"], { icon: PhosphorName; label: string }> = {
  pesagem: { icon: "scales", label: "Pesagem" },
  refeicoes: { icon: "forkKnife", label: "Refeições" },
  agua: { icon: "drop", label: "Água" },
};

/** Primeira visita: os poucos registros que dão vida ao gráfico, em anéis que se fecham. Tocar registra. */
export function StartRings({ items, onOpen }: { items: readonly StartItem[]; onOpen: (key: StartItem["key"]) => void }) {
  return (
    <div className="start-rings" role="group" aria-label="Sua linha de partida">
      {items.map((item) => (
        <button key={item.key} type="button" aria-label={`${item.label}: ${item.done} de ${item.total}`} onClick={() => onOpen(item.key)}>
          <span>
            <svg viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="30" r={RADIUS} />
              {item.done > 0 && <circle className="on" cx="30" cy="30" r={RADIUS} strokeDasharray={arcDash(RADIUS, (item.done / item.total) * 100)} />}
            </svg>
            <Phosphor name={item.done >= item.total ? "check" : ICONS[item.key].icon} size={26} />
          </span>
          {ICONS[item.key].label}
        </button>
      ))}
    </div>
  );
}
