import { addToLabel, mealSummary, type MealGroup } from "../../lib/diary-day";
import { mealArt } from "../../lib/food-art";
import { fmtKcal, fmtNumber } from "../../lib/format";
import type { DiaryEntry } from "../../types";
import { FoodArtRow } from "../FoodArt";
import { SatietyLine } from "../sintomas/SatietyLine";
import { DiaryLine } from "./DiaryLine";

type Props = {
  group: MealGroup;
  hideCalories: boolean;
  /** "Repetir agora" no dia de hoje; "Repetir hoje" em dias anteriores. */
  repeatLabel: string;
  highlightId: string | null;
  /** Registro em que "Como ficou?" fica à vista (o mais recente); nos outros, aparece ao abrir a linha. */
  askId: string | null;
  onAdd: (category: string) => void;
  onEdit: (entry: DiaryEntry) => void;
  onRepeat: (entry: DiaryEntry) => void;
  onRemove: (entry: DiaryEntry) => void;
};

function Kcal({ value }: { value: number }) {
  return (
    <span className="table-line-kcal">
      {fmtNumber(value)}
      <small> kcal</small>
    </span>
  );
}

/**
 * Um registro numa linha: a refeição, o prato em frase, o que foi comido em desenhos (ou a foto) e as kcal. Tocar mostra
 * o horário, a proteína e as ações.
 */
function MealRow({ entry, isAlone, group, ...props }: Props & { entry: DiaryEntry; isAlone: boolean }) {
  const { hideCalories, highlightId, askId, repeatLabel, onAdd, onEdit, onRepeat, onRemove } = props;
  const summary = mealSummary(entry);
  const sentence = summary.sentence || entry.title;
  const kcal = entry.calories ?? 0;
  const which = `${entry.title} das ${entry.time}`;
  const spoken = [isAlone ? group.category : "", entry.time, sentence, hideCalories ? "" : fmtKcal(kcal)]
    .filter(Boolean)
    .join(", ");
  return (
    <DiaryLine
      className={isAlone ? "" : "is-inner"}
      isHeading={isAlone}
      entryId={entry.id}
      isHighlighted={highlightId === entry.id}
      spoken={spoken}
      name={isAlone ? group.category : sentence}
      sub={isAlone ? summary.short || entry.title : undefined}
      fullSub={sentence}
      end={
        <>
          {entry.imageUrl ? (
            <img className="diary-thumb" src={entry.imageUrl} alt="" />
          ) : (
            <FoodArtRow arts={mealArt([entry])} />
          )}
          {!hideCalories && <Kcal value={kcal} />}
        </>
      }
      below={askId === entry.id ? <SatietyLine entry={entry} /> : undefined}
      details={
        <>
          <p className="diary-facts">
            <span>{entry.time}</span>
            {entry.macros && <span>{fmtNumber(Math.round(entry.macros.protein))} g de proteína</span>}
          </p>
          {askId !== entry.id && <SatietyLine entry={entry} />}
        </>
      }
      actions={[
        { label: "Editar", icon: "pencilSimple", ariaLabel: `Editar ${which}`, onSelect: () => onEdit(entry) },
        { label: "Repetir", icon: "repeat", ariaLabel: `${repeatLabel}: ${which}`, onSelect: () => onRepeat(entry) },
        { label: "Excluir", icon: "trash", ariaLabel: `Excluir ${which}`, onSelect: () => onRemove(entry) },
        { label: "Adicionar", icon: "plus", ariaLabel: addToLabel(group.category), onSelect: () => onAdd(group.category) },
      ]}
    />
  );
}

/** Uma refeição do dia. Com um registro só, uma linha; com mais, o nome com o subtotal e uma linha para cada. */
export function MealGroupCard(props: Props) {
  const { group, hideCalories } = props;
  if (group.entries.length === 1) return <MealRow {...props} entry={group.entries[0]} isAlone />;
  return (
    <section className="diary-group">
      <div className="table-line diary-group-head">
        <h3>{group.category}</h3>
        {!hideCalories && <Kcal value={group.calories} />}
      </div>
      {group.entries.map((entry) => (
        <MealRow key={entry.id} {...props} entry={entry} isAlone={false} />
      ))}
    </section>
  );
}
