import { MOOD_LABELS } from "../../lib/day";
import { wellbeingTitle } from "../../lib/diary-day";
import { fmtMl, fmtNumber } from "../../lib/format";
import { injectionDetail, injectionTitle } from "../../lib/injection";
import { SYMPTOM_LABELS, symptomText } from "../../lib/symptoms";
import { QUICK_WATER_ML, waterOfGoal } from "../../lib/water-entry";
import type { DiaryEntry, InjectionEntry } from "../../types";
import { MoodFace } from "../hoje/MoodFace";
import { Phosphor } from "../icons";
import { DiaryLine } from "./DiaryLine";
import { WaterGlasses } from "./WaterGlasses";
import "../sintomas/Sintomas.css";

const SYMPTOM_DOTS = [1, 2, 3] as const;

/** O copo do jogo americano em miniatura: abre a linha da água. */
function CupArt() {
  return (
    <svg className="cup-art" viewBox="0 0 48 48" aria-hidden="true">
      <circle className="cup-art-rim" cx="24" cy="24" r="17.5" />
      <circle className="cup-art-water" cx="24" cy="24" r="13" />
      <path className="cup-art-shine" d="M15.5 22c1-3.5 3.600-5.600 7-6" />
    </svg>
  );
}

/**
 * A água do dia: 10 copos, o total e o "+", que registra 250 ml. Tocar na linha mostra cada registro e "Outro volume";
 * sem nenhum registro, abre a folha.
 */
export function WaterLine({
  totalMl,
  goalMl,
  entries,
  highlightId,
  onAdd,
  onOther,
  onEdit,
  onRemove,
}: {
  totalMl: number;
  goalMl: number | null;
  entries: DiaryEntry[];
  highlightId: string | null;
  /** Um copo em um toque; ausente com restrição hídrica. */
  onAdd?: () => void;
  onOther: () => void;
  onEdit: (entry: DiaryEntry) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <DiaryLine
      className="diary-water"
      isHeading
      spoken={`Água, ${waterOfGoal(totalMl, goalMl)}`}
      lead={<CupArt />}
      name={<WaterGlasses totalMl={totalMl} goalMl={goalMl} />}
      end={
        <span className="table-line-kcal">
          <span data-testid="diary-water-total">{fmtNumber(totalMl)}</span>
          <small> ml</small>
        </span>
      }
      aside={
        <button
          type="button"
          className="diary-plus"
          aria-label={onAdd ? `Adicionar ${QUICK_WATER_ML} ml de água` : "Registrar água"}
          onClick={onAdd ?? onOther}
        >
          <Phosphor name="plus" />
        </button>
      }
      onSelect={entries.length ? undefined : onOther}
      // Um resultado da busca que é de água abre a lista para mostrar o registro.
      opensFor={highlightId !== null && entries.some((e) => e.id === highlightId)}
      details={
        <ul className="diary-water-list">
          {entries.map((e) => (
            <li key={e.id} className={highlightId === e.id ? "is-highlight" : ""} data-entry-id={e.id}>
              <span className="diary-water-time">{e.time}</span>
              <span className="diary-water-amount">{fmtMl(e.amountMl ?? 0)}</span>
              <button type="button" aria-label={`Editar água das ${e.time}`} onClick={() => onEdit(e)}>
                <Phosphor name="pencilSimple" size={22} />
              </button>
              <button type="button" aria-label={`Excluir água das ${e.time}`} onClick={() => onRemove(e.id)}>
                <Phosphor name="trash" size={22} />
              </button>
            </li>
          ))}
        </ul>
      }
      actions={[{ label: "Outro volume", icon: "drop", ariaLabel: "Outro volume de água", onSelect: onOther }]}
    />
  );
}

/** Bem-estar numa linha: o rosto da nota, a anotação (ou "Bem") e o sono; os efeitos e marcadores embaixo. */
export function WellbeingRow({
  entry,
  isHighlighted,
  onEdit,
  onRemove,
  onAdd,
}: {
  entry: DiaryEntry;
  isHighlighted: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onAdd: () => void;
}) {
  const { rating, symptoms = [], tags = [], sleepHours } = entry;
  const title = wellbeingTitle(entry);
  const mood = rating ? MOOD_LABELS[Math.min(5, Math.max(1, rating)) - 1] : "";
  const sleep = sleepHours !== undefined ? `${fmtNumber(sleepHours, 1)} h de sono` : "";
  const spoken = [title, mood === title ? "" : mood, entry.time, sleep, ...symptoms.map(symptomText), ...tags]
    .filter(Boolean)
    .join(", ");
  return (
    <DiaryLine
      className="diary-mood"
      isHeading
      entryId={entry.id}
      isHighlighted={isHighlighted}
      spoken={spoken}
      lead={rating ? <MoodFace rating={rating} size={32} /> : undefined}
      name={title}
      sub={
        symptoms.length || tags.length ? (
          <span className="diary-feelings">
            {/* Efeitos percebidos (SERINGA-07): o nome e a intensidade em pontinhos. */}
            {symptoms.map((s) => (
              <span key={s.key} className="diary-symptom">
                {SYMPTOM_LABELS[s.key]}
                <span className="symptom-mini">
                  {SYMPTOM_DOTS.map((level) => (
                    <i key={level} className={level <= s.intensity ? "is-on" : ""} />
                  ))}
                </span>
              </span>
            ))}
            {tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </span>
        ) : undefined
      }
      end={sleep ? <span className="table-line-time">{sleep}</span> : undefined}
      details={
        <p className="diary-facts">
          <span>{entry.time}</span>
          {mood && mood !== title && <span>{mood}</span>}
        </p>
      }
      actions={[
        { label: "Editar", icon: "pencilSimple", ariaLabel: `Editar bem-estar das ${entry.time}`, onSelect: onEdit },
        { label: "Excluir", icon: "trash", ariaLabel: `Excluir bem-estar das ${entry.time}`, onSelect: onRemove },
        { label: "Adicionar", icon: "plus", ariaLabel: "Adicionar outro registro de bem-estar", onSelect: onAdd },
      ]}
    />
  );
}

/** Aplicação registrada em "Calcular dose e registrar": o remédio, o local e o horário. */
export function InjectionRow({
  entry,
  isHighlighted,
  onEdit,
  onRemove,
  onAdd,
}: {
  entry: InjectionEntry;
  isHighlighted: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onAdd: () => void;
}) {
  const title = injectionTitle(entry);
  const detail = injectionDetail(entry);
  return (
    <DiaryLine
      className="diary-dose"
      isHeading
      entryId={entry.id}
      isHighlighted={isHighlighted}
      spoken={[title, detail, entry.time].join(", ")}
      lead={<Phosphor name="syringe" size={28} />}
      name={title}
      sub={detail}
      end={<span className="table-line-time">{entry.time}</span>}
      details={entry.notes ? <p className="diary-facts">{entry.notes}</p> : undefined}
      actions={[
        { label: "Editar", icon: "pencilSimple", ariaLabel: `Editar aplicação ${title}`, onSelect: onEdit },
        { label: "Excluir", icon: "trash", ariaLabel: `Excluir aplicação ${title}`, onSelect: onRemove },
        { label: "Adicionar", icon: "plus", ariaLabel: "Registrar outra aplicação", onSelect: onAdd },
      ]}
    />
  );
}
