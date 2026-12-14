import { titleTier, type InsightChip, type InsightSheetModel } from "../../lib/day";
import { sentenceCase } from "../../lib/text";
import { Phosphor } from "../icons";

/**
 * A data de outro dia, no alto da mesa: o toque leva ao Diário. A frase nova entra deslizando; o botão é o mesmo,
 * então o foco não se perde.
 */
export function SayLine({ id, title, label, onOpen }: { id: string; title: string; label: string; onOpen: () => void }) {
  return (
    <h2 id={id} className="table-say" data-length={titleTier(title)}>
      <button type="button" className="say-btn" aria-label={label} onClick={onOpen}>
        <span key={title} className="say-text">
          {title}
          <Phosphor name="caretRight" size="0.62em" className="say-caret" />
        </span>
      </button>
    </h2>
  );
}

/** O que sustenta a frase, uma linha para cada motivo; os que têm detalhe abrem a própria folha. */
export function SayNotes({ chips, onOpen }: { chips: readonly InsightChip[]; onOpen: (sheet: InsightSheetModel) => void }) {
  if (!chips.length) return null;
  return (
    <ul className="say-notes">
      {chips.map((chip) => (
        <li key={`${chip.kind}:${chip.full}`}>
          {chip.sheet ? (
            <button type="button" data-chip={chip.sheet.id} aria-haspopup="dialog" onClick={() => onOpen(chip.sheet!)}>
              {sentenceCase(chip.full)}
              <Phosphor name="caretRight" size={18} />
            </button>
          ) : (
            <p>{sentenceCase(chip.full)}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
