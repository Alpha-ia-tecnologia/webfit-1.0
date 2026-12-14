import { BODY_PRIVACY_COPY, hiddenJourneyText } from "../../lib/body-privacy";
import type { NextWeighIn } from "../../lib/evolution";
import { Phosphor } from "../icons";

/** "Ocultar números do corpo" (ESPACO-13): quantas pesagens e a próxima, sem peso, curva, meta nem variação. */
export function HiddenWeight({
  count,
  next,
  onWeighIns,
  onAdjust,
}: {
  count: number;
  /** Próxima pesagem sugerida; null em perfil calmo. */
  next: NextWeighIn | null;
  onWeighIns: () => void;
  onAdjust: () => void;
}) {
  return (
    <div className="hidden-weight" data-testid="journey-hidden">
      <Phosphor name="eyeSlash" size={40} />
      <p>{hiddenJourneyText(count)}</p>
      {next && <p className="hidden-weight-next">{next.label}</p>}
      <div>
        <button type="button" onClick={onWeighIns} aria-haspopup="dialog">
          <Phosphor name="scales" size={22} />
          {BODY_PRIVACY_COPY.weighIns}
        </button>
        <button type="button" onClick={onAdjust}>
          <Phosphor name="slidersHorizontal" size={22} />
          {BODY_PRIVACY_COPY.adjust}
        </button>
      </div>
    </div>
  );
}
