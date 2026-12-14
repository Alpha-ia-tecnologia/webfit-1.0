import { useMemo, useState } from "react";
import { useApp } from "../../lib/context";
import { GROUP_ART } from "../../lib/food-art";
import { dayVariety, FOOD_GROUP_TOTAL, FOOD_GROUPS, VARIETY_COPY } from "../../lib/food-groups";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import { Modal } from "../UI";
import "./Quality.css";

/**
 * Variedade do dia (DIARIO-12): os 7 grupos do Guia Alimentar em desenhos, com cor quando apareceram nas refeições. Só
 * aparece com pelo menos uma refeição com alimentos. Lê só tipo, data e alimentos, nunca calorias: é igual com "Ocultar
 * calorias" e para perfis sensíveis. Sem vermelho, sem comemoração, sem sequência. Tocar mostra os nomes.
 */
export function QualityCard({ date }: { date: string }) {
  const { state } = useApp();
  const variety = useMemo(() => dayVariety(state.diary, date), [state.diary, date]);
  const [isOpen, setOpen] = useState(false);
  if (!variety.mealCount) return null;
  const present = new Set(variety.present);
  return (
    <section className="table-line diary-quality" aria-labelledby="diary-quality-title">
      <h2 id="diary-quality-title" className="sr-only">
        {VARIETY_COPY.title}
      </h2>
      <button type="button" className="quality-row" aria-haspopup="dialog" aria-label={variety.speech} onClick={() => setOpen(true)}>
        {FOOD_GROUPS.map((group) => (
          <FoodArt key={group.key} art={GROUP_ART[group.key]} isIdle={!present.has(group.key)} />
        ))}
      </button>
      {isOpen && (
        <Modal title={VARIETY_COPY.title} onClose={() => setOpen(false)}>
          <p className="quality-caption">
            {variety.count} de {FOOD_GROUP_TOTAL} grupos de alimentos
          </p>
          <ul className="quality-legend" aria-label={VARIETY_COPY.legend}>
            {FOOD_GROUPS.map((group) => {
              const isPresent = present.has(group.key);
              return (
                <li key={group.key} className={isPresent ? "is-present" : undefined}>
                  <FoodArt art={GROUP_ART[group.key]} isIdle={!isPresent} />
                  <span className="quality-label">{group.short}</span>
                  {isPresent ? (
                    <Phosphor name="check" size={22} />
                  ) : (
                    <span className="sr-only">{VARIETY_COPY.absent}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="quality-info">{VARIETY_COPY.infoText}</p>
        </Modal>
      )}
    </section>
  );
}
