import { useId, type RefObject } from "react";
import { ChefHat } from "../icons";
import { compactExpiry, pantryEmoji } from "../../lib/pantry-view";
import { firstUseModel, USE_FIRST_COPY, USE_FIRST_REMINDER } from "../../lib/use-first";
import type { PantryItem } from "../../types";
import "./Kitchen.css";
import { EmojiArt } from "../EmojiArt";

type Props = {
  items: readonly PantryItem[];
  today: string;
  hide: boolean;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  /** Gerar receitas priorizando o que vence (mesmas regras de "Criar receitas"). */
  canGenerate: boolean;
  onCreate: () => void;
  /** Por que "Receitas com eles" está desligado (descrição do botão). */
  disabledReason?: string;
};

/**
 * "Use primeiro" (AGENTE-13), no topo da Despensa: o que vence nos próximos 3 dias, pela validade que a pessoa
 * informou, com "Receitas com eles". Tom de "confira antes de usar", nunca alarme nem vermelho. Nada vence → nada
 * aparece.
 */
export function UseFirstCard({ items, today, hide, headingRef, canGenerate, onCreate, disabledReason }: Props) {
  const titleId = useId();
  const model = firstUseModel(items, today, hide);
  if (!model) return null;
  const leadId = `${titleId}-lead`;
  const reasonId = `${titleId}-reason`;
  const hasReason = !canGenerate && !!disabledReason;
  return (
    <section className="use-first is-hero" data-testid="use-first-card" aria-labelledby={titleId}>
      <div className="use-first-hero-head">
        <div className="use-first-hero-title">
          <h2 id={titleId} ref={headingRef} tabIndex={-1}>
            {USE_FIRST_REMINDER.title}
          </h2>
          <p className="use-first-window">{USE_FIRST_COPY.window}</p>
        </div>
        <button
          type="button"
          className="use-first-go"
          aria-label={USE_FIRST_COPY.create}
          aria-describedby={hasReason ? reasonId : undefined}
          disabled={!canGenerate}
          onClick={onCreate}
        >
          <ChefHat size={18} aria-hidden="true" />
          {USE_FIRST_COPY.recipes}
        </button>
      </div>
      <ul className="use-first-tiles" aria-label={USE_FIRST_COPY.listLabel} aria-describedby={leadId}>
        {model.chips.map((chip) => (
          <li key={chip.id} className="use-first-tile" data-testid="use-first-chip">
            <span className="use-first-tile-glyph" aria-hidden="true">
              <EmojiArt emoji={pantryEmoji(chip.name)} size={30} />
            </span>
            <span className="use-first-tile-when" aria-hidden="true">
              {compactExpiry(chip.expiresOn, today)}
            </span>
            <span className="use-first-tile-name" aria-hidden="true">
              {chip.name}
            </span>
            <span className="sr-only">{chip.aria}</span>
          </li>
        ))}
        {model.more > 0 && (
          <li className="use-first-tile is-more">
            <span aria-hidden="true">{USE_FIRST_COPY.more(model.more)}</span>
            <span className="sr-only">{USE_FIRST_COPY.moreLabel(model.more)}</span>
          </li>
        )}
      </ul>
      <p id={leadId} className="sr-only">{`${model.lead} ${USE_FIRST_COPY.note}`}</p>
      {hasReason && (
        <p id={reasonId} className="sr-only">
          {disabledReason}
        </p>
      )}
    </section>
  );
}
