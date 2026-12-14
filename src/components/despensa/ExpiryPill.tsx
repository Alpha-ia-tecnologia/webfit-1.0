import type { ExpiryPill as ExpiryPillData } from "../../lib/pantry-view";

/**
 * Validade na linha do alimento: "2 dias" com fundo claro de aviso perto do fim ou vencido, "5 dias" /
 * "3 meses" só em texto quando está em dia. Nunca vermelho; o leitor de tela ouve a frase completa com a data.
 */
export function ExpiryPill({ pill }: { pill: ExpiryPillData }) {
  return (
    <span className={`pantry-pill ${pill.tone}`} data-testid={`pantry-expiry-${pill.tone}`}>
      <span aria-hidden="true">{pill.compact}</span>
      <span className="sr-only">{pill.full}</span>
    </span>
  );
}
