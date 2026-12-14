import { useEffect, useId, useState, type ReactNode } from "react";
import type { PhosphorName } from "../../design/phosphor";
import { ancestorsOf, usePickedFrom } from "../focusFallback";
import { Phosphor } from "../icons";

export type LineAction = {
  label: string;
  icon: PhosphorName;
  onSelect: () => void;
  /** Nome completo para o leitor de tela quando o rótulo é curto demais sozinho. */
  ariaLabel?: string;
};

/** O que fazer com o registro, à vista quando a linha está aberta (no lugar do menu "⋯"). */
export function LineActions({ actions }: { actions: LineAction[] }) {
  // Excluir e Editar tiram a linha da tela: o foco segue para o título mais próximo, nunca para o <body>.
  const pickedFrom = usePickedFrom();
  return (
    <div className="diary-actions">
      {actions.map(({ label, icon, onSelect, ariaLabel }) => (
        <button
          key={label}
          type="button"
          aria-label={ariaLabel}
          onClick={(event) => {
            pickedFrom.current = ancestorsOf(event.currentTarget);
            onSelect();
          }}
        >
          <Phosphor name={icon} size={20} />
          {label}
        </button>
      ))}
    </div>
  );
}

type Props = {
  /** Nome da linha inteira para o leitor de tela ("Almoço, 12:20, arroz e feijão, 590 kcal"). */
  spoken: string;
  name: ReactNode;
  sub?: ReactNode;
  /** O mesmo apoio por extenso, no lugar do curto quando a linha está aberta. */
  fullSub?: ReactNode;
  /** Desenho antes do nome. */
  lead?: ReactNode;
  /** Desenhos, números e horário depois do nome. */
  end?: ReactNode;
  /** Botão ao lado, fora do toque da linha (o "+"). */
  aside?: ReactNode;
  /** Pergunta que fica à vista com a linha fechada ("Como ficou?"). */
  below?: ReactNode;
  /** O que a linha aberta mostra; sem ele e sem ações, `onSelect` responde ao toque. */
  details?: ReactNode;
  actions?: LineAction[];
  onSelect?: () => void;
  isHeading?: boolean;
  entryId?: string;
  isHighlighted?: boolean;
  /** Abre sozinha quando a busca trouxe a pessoa até um registro de dentro dela. */
  opensFor?: boolean;
  className?: string;
};

/**
 * Uma linha do Diário: nome, desenhos e número. Tocar abre o resto no lugar (horário, proteína e o que dá para fazer),
 * sem menu escondido.
 */
export function DiaryLine({
  spoken,
  name,
  sub,
  fullSub = sub,
  lead,
  end,
  aside,
  below,
  details,
  actions = [],
  onSelect,
  isHeading = false,
  entryId,
  isHighlighted = false,
  opensFor = false,
  className = "",
}: Props) {
  const [isOpen, setOpen] = useState(false);
  const panelId = useId();
  useEffect(() => {
    if (opensFor) setOpen(true);
  }, [opensFor]);
  const hit = (
    <button
      type="button"
      className="table-line-hit"
      aria-label={spoken}
      aria-expanded={onSelect ? undefined : isOpen}
      aria-controls={!onSelect && isOpen ? panelId : undefined}
      onClick={onSelect ?? (() => setOpen(!isOpen))}
    >
      {lead}
      <span className="table-line-copy">
        <span className="table-line-name">{name}</span>
        {sub && <span className="table-line-sub">{isOpen ? fullSub : sub}</span>}
      </span>
      {end}
    </button>
  );
  return (
    <div
      className={`table-line diary-line ${isHighlighted ? "is-highlight" : ""} ${className}`}
      data-entry-id={entryId}
    >
      <div className="diary-line-row">
        {isHeading ? <h3>{hit}</h3> : hit}
        {aside}
      </div>
      {below}
      {!onSelect && isOpen && (
        <div id={panelId} className="diary-panel">
          {details}
          {actions.length > 0 && <LineActions actions={actions} />}
        </div>
      )}
    </div>
  );
}

/** Algo do dia ainda sem registro: apagado, com o "+" no fim. A linha inteira é o botão. */
export function OpenLine({
  name,
  time,
  lead,
  ariaLabel,
  onSelect,
}: {
  name: string;
  time?: string;
  lead?: ReactNode;
  ariaLabel?: string;
  onSelect: () => void;
}) {
  return (
    <div className="table-line diary-line is-open">
      <button type="button" className="table-line-hit" aria-label={ariaLabel} onClick={onSelect}>
        {lead}
        <span className="table-line-name">{name}</span>
        {time && <span className="table-line-time">{time}</span>}
        <Phosphor name="plus" />
      </button>
    </div>
  );
}
