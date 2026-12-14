import { useEffect, useRef, useState } from "react";
import { fmtNumber } from "../../lib/format";
import { tapFeedback } from "../../lib/haptics";
import { cupLevel } from "../../lib/plate";
import { QUICK_WATER_ML, waterOfGoal } from "../../lib/water-entry";
import { CountUp } from "../Metric";
import { Phosphor } from "../icons";
import { usePour } from "../usePour";
import { useCelebration } from "../hoje/useCelebration";

/**
 * O copo visto de cima: tocar soma um copo; segurar faz ele crescer e encher e, ao soltar, entra o que foi servido.
 * Com restrição de líquidos (`onAdd` ausente) o toque abre a folha, onde a pessoa digita o volume.
 */
export function WaterCup({
  ml,
  goalMl,
  day,
  isCalled,
  canCelebrate,
  onAdd,
  onOpen,
}: {
  ml: number;
  goalMl: number | null;
  day: string;
  isCalled: boolean;
  canCelebrate: boolean;
  /** Grava o volume; recebe o copo, de onde a gota sai para o fio do dia. */
  onAdd?: (ml: number, cup: HTMLElement) => Promise<unknown>;
  onOpen: () => void;
}) {
  /** O que já entrou segurando, a partir do total em que a pessoa começou; null fora disso. */
  const [held, setHeld] = useState<{ from: number; added: number } | null>(null);
  const live = useRef(held);
  const button = useRef<HTMLButtonElement>(null);
  const pour = usePour((added) => {
    live.current = { from: live.current?.from ?? ml, added };
    setHeld(live.current);
  });
  const isCelebrating = useCelebration(goalMl !== null && ml >= goalMl, canCelebrate, ml, day);
  // Enchendo, o dedo que escorrega não rola a página; antes disso, rolar por cima do copo continua livre.
  useEffect(() => {
    const cup = button.current;
    const hold = (event: TouchEvent) => {
      if (live.current) event.preventDefault();
    };
    cup?.addEventListener("touchmove", hold, { passive: false });
    return () => cup?.removeEventListener("touchmove", hold);
  }, []);
  const release = (isKept: boolean) => {
    pour.stop();
    const poured = live.current;
    if (!poured || !onAdd) return;
    const finish = () => {
      live.current = null;
      setHeld(null);
    };
    if (!isKept) return finish();
    tapFeedback();
    // O número fica no que a pessoa serviu até o registro entrar no dia: nada volta para trás.
    void onAdd(poured.added, button.current!).finally(finish);
  };
  const total = held ? held.from + held.added : ml;
  return (
    <button
      ref={button}
      type="button"
      className={["one-cup", held ? "is-held" : "", isCelebrating ? "is-celebrating" : ""].filter(Boolean).join(" ")}
      data-called={isCalled || undefined}
      aria-label={`Água: ${waterOfGoal(ml, goalMl)}. ${onAdd ? `Adicionar ${QUICK_WATER_ML} ml; segurar enche` : "Registrar"}`}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (!onAdd || event.button !== 0 || live.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pour.start();
      }}
      onPointerUp={() => release(true)}
      onPointerCancel={() => release(false)}
      onClick={(event) => {
        // Soltar depois de encher também chega aqui como clique: o volume já foi registrado.
        if (live.current) return;
        if (!onAdd) return onOpen();
        tapFeedback();
        void onAdd(QUICK_WATER_ML, event.currentTarget);
      }}
    >
      <i style={{ transform: `scale(${cupLevel(total, goalMl)})` }} />
      <span>
        {!held && <Phosphor name="drop" size={20} />}
        <strong>{held ? `+${fmtNumber(held.added)}` : <CountUp value={ml} />}</strong>
        ml
      </span>
    </button>
  );
}
