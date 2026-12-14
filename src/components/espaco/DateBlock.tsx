import { dateBlock } from "../../lib/appointments";
import "./DateBlock.css";

type Props = {
  /** AAAA-MM-DD. */
  date: string;
  /** lg: próxima consulta (64 px) · sm: linhas da agenda (44 px). */
  size: "lg" | "sm";
};

/** Bloco de data decorativo: a leitura completa vai em texto (oculto ou visível) ao lado. */
export function DateBlock({ date, size }: Props) {
  const block = dateBlock(date);
  return (
    <span className={`date-block is-${size}`} aria-hidden="true">
      <span>{block.weekday}</span>
      <strong>{block.day}</strong>
      <span>{block.month}</span>
    </span>
  );
}
