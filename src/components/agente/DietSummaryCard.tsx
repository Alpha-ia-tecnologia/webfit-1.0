import { useId, useState } from "react";
import { dietHighlights } from "../../lib/diet";
import type { ChatMessage } from "../../types";
import { Phosphor } from "../icons";
import { RichText } from "../RichText";
import { useBodyNumbersHidden } from "../useBodyNumbersHidden";

/**
 * A dieta gerada, numa linha da conversa: tocar abre os pontos (e, deles, o texto inteiro) e "Abrir" leva à dieta
 * atual. Planos antigos só dizem que são a versão anterior.
 */
export function DietSummaryCard({
  message,
  isCurrent,
  hideCalories,
  onOpen,
  time,
}: {
  message: ChatMessage;
  isCurrent: boolean;
  hideCalories: boolean;
  onOpen: () => void;
  /** Hora do pedido ("07:05"). */
  time: string;
}) {
  const [isOpen, setOpen] = useState(false);
  const [hasText, setHasText] = useState(false);
  const bodyId = useId();
  // Plano salvo antes de ligar "Ocultar números do corpo" também passa pela máscara.
  const hideBody = useBodyNumbersHidden();
  const points = dietHighlights(message.text, hideCalories, undefined, hideBody);
  return (
    <div className="diet-summary">
      <div className="diet-summary-head">
        <button type="button" aria-expanded={isOpen} aria-controls={bodyId} onClick={() => setOpen(!isOpen)}>
          <Phosphor name="bowlFood" size={28} />
          <span>
            Dieta criada
            <small>{isCurrent ? time : `${time}, versão anterior`}</small>
          </span>
          <Phosphor name="caretDown" size={20} />
        </button>
        {isCurrent && (
          <button type="button" className="diet-summary-open" aria-label="Abrir dieta" onClick={onOpen}>
            Abrir
          </button>
        )}
      </div>
      <div id={bodyId} className="diet-summary-body" hidden={!isOpen}>
        {hasText ? (
          <RichText text={message.text} hideCalories={hideCalories} className="diet-summary-text" />
        ) : (
          <ul className="diet-summary-points">
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}
        <button type="button" className="text-btn" aria-expanded={hasText} onClick={() => setHasText(!hasText)}>
          {hasText ? "Mostrar resumo" : "Ver texto completo"}
        </button>
      </div>
    </div>
  );
}
