import { useState } from "react";
import { MACRO_ART } from "../../lib/food-art";
import { fmtNumber } from "../../lib/format";
import { FoodArt } from "../FoodArt";
import { CountUp } from "../Metric";
import "./Macros.css";

export type MacroValue = {
  key: string;
  label: string;
  value: number;
  goal: number | null;
  percent: number | null;
};

const goalText = (macro: MacroValue) => (macro.goal !== null ? ` de ${fmtNumber(macro.goal)} g` : " g");

/**
 * Proteína, carboidratos e gorduras do dia, no Hoje e no Diário: um alimento que representa cada um, os gramas e a
 * barra até a meta. O nome e a meta aparecem ao tocar; o leitor de tela sempre os diz.
 */
export function MacroSummary({ macros }: { macros: MacroValue[] }) {
  const [isNamed, setNamed] = useState(false);
  return (
    <div className="day-macros" role="group" aria-label="Macronutrientes do dia">
      {macros.map((macro) => (
        <button
          key={macro.key}
          type="button"
          className="day-macro"
          aria-label={`${macro.label}: ${fmtNumber(macro.value)}${goalText(macro)}`}
          aria-expanded={isNamed}
          onClick={() => setNamed(!isNamed)}
        >
          <FoodArt art={MACRO_ART[macro.key as keyof typeof MACRO_ART]} />
          <strong>
            <CountUp value={macro.value} />
            <small> g</small>
          </strong>
          <span className="day-macro-bar">
            <span className={`macro-${macro.key}`} style={{ transform: `scaleX(${(macro.percent ?? 0) / 100})` }} />
          </span>
          {isNamed && (
            <span className="day-macro-name">
              {macro.label}
              {macro.goal !== null && <span>de {fmtNumber(macro.goal)} g</span>}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
