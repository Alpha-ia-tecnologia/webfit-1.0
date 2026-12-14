import { useEffect, useRef, useState, type RefObject } from "react";
import { adjustmentChipText, proteinChipText } from "../../lib/day";
import { balanceEquation } from "../../lib/diary-day";
import type { DailyTarget } from "../../lib/domain";
import { fmtNumber } from "../../lib/format";
import { macroBars, percentOf, type Totals } from "../../lib/today";
import { MACRO_ART } from "../../lib/food-art";
import { FoodArt } from "../FoodArt";
import { MacroSummary } from "../hoje/MacroSummary";
import { MacroDonut } from "./MacroDonut";

/** Mostra a faixa fixa quando o balanço some por baixo do cabeçalho. */
function useStickyBand(card: RefObject<HTMLElement | null>) {
  const [top, setTop] = useState(0);
  const [isShown, setShown] = useState(false);
  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".app-header");
    if (!header || typeof ResizeObserver === "undefined") return;
    const measure = () => setTop(Math.round(header.getBoundingClientRect().height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = card.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setShown(!entry.isIntersecting && entry.boundingClientRect.top < top),
      { rootMargin: `-${top}px 0px 0px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [card, top]);
  return { top, isShown };
}

/**
 * Balanço do dia no Diário (DIARIO-09): "165 kcal restantes de 1.800", a barra do que já foi e os macros do mesmo
 * bloco do Hoje; tocar no número abre "Como calculamos". Ao rolar, uma faixa fina fica sob o cabeçalho. O ajuste
 * dinâmico do dia aparece escrito embaixo da barra, só quando houve. Com as calorias ocultas não há número de kcal nem
 * explicação, só a proporção dos macros.
 */
export function BalanceCard({
  totals,
  goals,
  hideCalories,
  isToday,
  onExplain,
}: {
  totals: Totals;
  goals: DailyTarget;
  hideCalories: boolean;
  /** "Balanço de hoje" no dia de hoje; "Balanço do dia" nos outros. */
  isToday: boolean;
  onExplain: () => void;
}) {
  const card = useRef<HTMLElement>(null);
  const band = useStickyBand(card);
  const macros = macroBars(totals, goals);
  const equation = hideCalories ? null : balanceEquation(totals.calories, goals.calories);
  const percent = percentOf(totals.calories, goals.calories) ?? 0;
  const canExplain = equation !== null;
  // Delta do ajuste (kcal ou, sem ajuste de kcal, a proteína somada); a frase inteira fica no title.
  const delta = adjustmentChipText(goals, { hideCalories, isToday }) ?? proteinChipText(goals.proteinBoost);
  const deltaNote = goals.adjustmentNote ?? undefined;
  const kcal = equation ? equation.result : totals.calories;
  const words = !equation
    ? "kcal no dia"
    : equation.over
      ? `kcal acima de ${fmtNumber(equation.goal)}`
      : `kcal restantes de ${fmtNumber(equation.goal)}`;
  const line = (
    <>
      <strong>{fmtNumber(kcal)}</strong> <span>{words}</span>
    </>
  );
  return (
    <>
      <section ref={card} className="diary-balance stagger-1" aria-labelledby="diary-balance-title">
        <h2 id="diary-balance-title" className="sr-only">
          {isToday ? "Balanço de hoje" : "Balanço do dia"}
        </h2>
        {!hideCalories && (
          <div className="diary-left">
            {canExplain ? (
              <button
                type="button"
                className="diary-left-line"
                aria-label={`${fmtNumber(kcal)} ${words}. Como calculamos`}
                aria-haspopup="dialog"
                onClick={onExplain}
              >
                {line}
              </button>
            ) : (
              <p className="diary-left-line">{line}</p>
            )}
            {equation && (
              <span className="diary-balance-bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${percent / 100})` }} />
              </span>
            )}
          </div>
        )}
        {delta && (
          <p className="balance-delta" data-testid="balance-delta" title={deltaNote}>
            {delta}
          </p>
        )}
        {hideCalories && <MacroDonut macros={totals} />}
        <MacroSummary macros={macros} />
      </section>
      {/* Âncora de altura zero: gruda sob o cabeçalho e desenha a faixa só depois que o balanço sai. */}
      <div className="diary-band-anchor" style={{ top: band.top }}>
        {band.isShown && (
          <div className="diary-band" aria-hidden="true">
            {!hideCalories && (
              <span className="diary-band-kcal">
                {fmtNumber(kcal)}
                <small>{!equation ? " kcal" : equation.over ? " kcal acima" : " kcal restantes"}</small>
              </span>
            )}
            <span className="diary-band-macros">
              {macros.map((m) => (
                <span key={m.key}>
                  <FoodArt art={MACRO_ART[m.key as keyof typeof MACRO_ART]} />
                  {fmtNumber(m.value)} g
                </span>
              ))}
            </span>
          </div>
        )}
      </div>
    </>
  );
}
