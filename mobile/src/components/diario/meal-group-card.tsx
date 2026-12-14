import type { Ref } from "react";
import { Image, View } from "react-native";
import { addToLabel, mealSummary, type MealGroup } from "@shared/lib/diary-day";
import { mealArt } from "@shared/lib/food-art";
import { fmtKcal, fmtNumber } from "@shared/lib/format";
import type { DiaryEntry } from "@shared/types";
import { AppText } from "@/components/ui";
import { LineAmount, LineArts, TableLine } from "@/components/ui/table-line";
import { makeStyles } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { DiaryLine, LineFacts } from "./diary-line";
import { SatietyLine } from "./satiety-line";

type Props = {
  group: MealGroup;
  hideCalories: boolean;
  /** "Repetir agora" no dia de hoje; "Repetir hoje" em dias anteriores. */
  repeatLabel: string;
  highlightId: string | null;
  /** Recebe a linha destacada por um resultado da busca (para rolar até ela). */
  highlightRef: Ref<View>;
  /** Registro em que "Como ficou?" fica à vista (o mais recente); nos outros, aparece ao abrir a linha. */
  askId: string | null;
  onAdd: (category: string) => void;
  onEdit: (entry: DiaryEntry) => void;
  onRepeat: (entry: DiaryEntry) => void;
  onRemove: (entry: DiaryEntry) => void;
};

/**
 * Um registro numa linha (MealRow do web): a refeição, o prato em frase, o que foi comido em desenhos (ou a foto) e as
 * kcal. Tocar mostra o horário, a proteína e as ações.
 */
function MealRow({ entry, isAlone, group, ...props }: Props & { entry: DiaryEntry; isAlone: boolean }) {
  const styles = useStyles();
  const { hideCalories, highlightId, highlightRef, askId, repeatLabel, onAdd, onEdit, onRepeat, onRemove } = props;
  const summary = mealSummary(entry);
  const sentence = summary.sentence || entry.title;
  const kcal = entry.calories ?? 0;
  const which = `${entry.title} das ${entry.time}`;
  const spoken = [isAlone ? group.category : "", entry.time, sentence, hideCalories ? "" : fmtKcal(kcal)].filter(Boolean).join(", ");
  const protein = entry.macros ? `${fmtNumber(Math.round(entry.macros.protein))} g de proteína` : "";
  return (
    <DiaryLine
      isHeading={isAlone}
      isInner={!isAlone}
      isHighlighted={highlightId === entry.id}
      highlightRef={highlightRef}
      testID={`diary-entry-${entry.id}`}
      spoken={spoken}
      name={isAlone ? group.category : sentence}
      sub={isAlone ? summary.short || entry.title : undefined}
      fullSub={isAlone ? sentence : undefined}
      end={
        <>
          {entry.imageUrl ? (
            <Image source={{ uri: entry.imageUrl }} style={styles.thumb} accessibilityIgnoresInvertColors />
          ) : (
            <LineArts arts={mealArt([entry])} />
          )}
          {hideCalories ? null : <LineAmount value={kcal} isInner={!isAlone} />}
        </>
      }
      below={askId === entry.id ? <SatietyLine entry={entry} /> : undefined}
      details={
        <>
          <LineFacts facts={[entry.time, protein].filter(Boolean)} />
          {askId !== entry.id && <SatietyLine entry={entry} />}
        </>
      }
      actions={[
        { label: "Editar", icon: "pencilSimple", spoken: `Editar ${which}`, onSelect: () => onEdit(entry) },
        { label: "Repetir", icon: "repeat", spoken: `${repeatLabel}: ${which}`, onSelect: () => onRepeat(entry) },
        { label: "Excluir", icon: "trash", spoken: `Excluir ${which}`, onSelect: () => onRemove(entry) },
        { label: "Adicionar", icon: "plus", spoken: addToLabel(group.category), onSelect: () => onAdd(group.category) },
      ]}
    />
  );
}

/**
 * Uma refeição do dia (MealGroupCard do web). Com um registro só, uma linha; com mais, o nome com o subtotal e uma
 * linha para cada.
 */
export function MealGroupCard(props: Props) {
  const styles = useStyles();
  const { group, hideCalories } = props;
  if (group.entries.length === 1) return <MealRow {...props} entry={group.entries[0]!} isAlone />;
  return (
    <View testID="diary-group">
      <TableLine style={styles.head}>
        <AppText size={fontSize.lg} lineHeight={20.4} accessibilityRole="header" style={styles.title}>
          {group.category}
        </AppText>
        {hideCalories ? null : <LineAmount value={group.calories} testID="diary-subtotal" />}
      </TableLine>
      {group.entries.map((entry) => (
        <MealRow key={entry.id} {...props} entry={entry} isAlone={false} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  head: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 48 },
  title: { flex: 1, minWidth: 0 },
  thumb: { width: 40, height: 40, borderRadius: 10 },
}));
