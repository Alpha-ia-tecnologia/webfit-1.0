import { useState } from "react";
import type { InsightChip, InsightSheetAction, InsightSheetModel } from "../../lib/day";
import { mealWord } from "../../lib/diary-day";
import { InsightSheet } from "../signals/InsightSheet";
import { Modal } from "../UI";
import { Balloon, type Voice } from "./Balloon";
import { SayNotes } from "./SayLine";

/**
 * A fala enquanto o dia está em branco (HOJE-X3): o cumprimento e o primeiro passo, sem cobrança. Tocar no balão
 * abre três registros de um toque e os recados do dia, se houver.
 */
export function StartCard({
  voice,
  onSpoken,
  mealCategory,
  quickWaterMl,
  chips,
  onMeal,
  onWater,
  onMood,
  onSheetAction,
  onDismiss,
}: {
  /** O cumprimento com o primeiro passo do dia. */
  voice: Voice;
  onSpoken: () => void;
  mealCategory: string;
  /** Volume do toque único; null com restrição hídrica (abre o formulário de volume). */
  quickWaterMl: number | null;
  /** Recado do agente, alerta, sinais e ajuste da meta. */
  chips: InsightChip[];
  onMeal: () => void;
  onWater: () => void;
  onMood: () => void;
  onSheetAction: (action: InsightSheetAction) => void;
  onDismiss: (key: string) => void;
}) {
  const [isOpen, setOpen] = useState(false);
  const [note, setNote] = useState<InsightSheetModel | null>(null);
  const close = () => {
    setNote(null);
    setOpen(false);
  };
  const then = (run: () => void) => () => {
    close();
    run();
  };
  return (
    <section className="start-card" data-testid="start-card" aria-labelledby="start-title">
      <Balloon id="start-title" voice={voice} onSpoken={onSpoken} onOpen={() => setOpen(true)} />
      {isOpen && (
        <Modal title="Comece seu dia" className="say-sheet" onClose={close}>
          <div className="say-body" data-testid="say-sheet">
            <SayNotes chips={chips} onOpen={setNote} />
          </div>
          <div className="say-actions">
            <button type="button" className="btn" onClick={then(onMeal)}>
              Registrar {mealWord(mealCategory)}
            </button>
            <button type="button" className="btn-secondary" onClick={then(onWater)}>
              {quickWaterMl ? `Registrar ${quickWaterMl} ml de água` : "Registrar água"}
            </button>
            <button type="button" className="btn-secondary" onClick={then(onMood)}>
              Registrar bem-estar
            </button>
          </div>
        </Modal>
      )}
      {note && (
        <InsightSheet
          sheet={note}
          onAction={(chosen) => then(() => onSheetAction(chosen))()}
          onDismiss={(key) => {
            setNote(null);
            onDismiss(key);
          }}
          onClose={() => setNote(null)}
        />
      )}
    </section>
  );
}
