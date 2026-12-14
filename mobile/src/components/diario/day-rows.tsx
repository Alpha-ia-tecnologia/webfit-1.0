import type { Ref } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { MOOD_LABELS } from "@shared/lib/day";
import { waterGlasses, wellbeingTitle } from "@shared/lib/diary-day";
import { fmtMl, fmtNumber } from "@shared/lib/format";
import { injectionDetail, injectionTitle } from "@shared/lib/injection";
import { SYMPTOM_LABELS, symptomText } from "@shared/lib/symptoms";
import { QUICK_WATER_ML, waterOfGoal } from "@shared/lib/water-entry";
import type { DiaryEntry, InjectionEntry, Symptom } from "@shared/types";
import { MoodFace } from "@/components/hoje/mood-face";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { LineAmount, LineTime } from "@/components/ui/table-line";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";
import { DiaryLine, LineFacts } from "./diary-line";

/** Copinho de 13 × 18 com a boca mais larga que o fundo (o clip-path do web). */
const GLASS = { width: 13, height: 18, path: "M0 0H13L10.920 18H2.080Z" };
const CUP = { size: 36, narrow: 28, narrowBelow: 360 };
const INTENSITY_DOTS = [1, 2, 3] as const;

/** O copo do jogo americano em miniatura: abre a linha da água. */
function CupArt() {
  const colors = useThemeColors();
  const size = useWindowDimensions().width < CUP.narrowBelow ? CUP.narrow : CUP.size;
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Circle cx={24} cy={24} r={17.5} fill={colors.glassRim} />
      <Circle cx={24} cy={24} r={13} fill={colors.waterDeep} />
      <Path d="M15.5 22c1-3.5 3.600-5.600 7-6" fill="none" stroke={colors.glass} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * A água do dia em copos (WaterGlasses do web): a meta dividida em 10; sem meta, copos de 250 ml. Só desenho: o total
 * está escrito ao lado e no nome da linha. Acima da meta todos ficam cheios, sem alerta.
 */
function WaterGlasses({ totalMl, goalMl }: { totalMl: number; goalMl: number | null }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { filled, total } = waterGlasses(totalMl, goalMl);
  return (
    <View style={styles.glasses}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={styles.glass}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${GLASS.width} ${GLASS.height}`}>
            <Path d={GLASS.path} fill={i < filled ? colors.waterDeep : colors.tableLine} />
          </Svg>
        </View>
      ))}
    </View>
  );
}

/** Lápis e lixeira de um registro de água. */
function WaterButton({ label, icon, onPress }: { label: string; icon: "pencilSimple" | "trash"; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.small, pressed && styles.pressed]}>
      <Phosphor name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

/**
 * A água do dia (WaterLine do web): 10 copos, o total e o "+", que registra 250 ml. Tocar na linha mostra cada registro
 * e "Outro volume"; sem nenhum registro, abre a folha.
 */
export function WaterLine({
  totalMl,
  goalMl,
  entries,
  highlightId,
  highlightRef,
  onAdd,
  onOther,
  onEdit,
  onRemove,
}: {
  totalMl: number;
  goalMl: number | null;
  entries: DiaryEntry[];
  highlightId: string | null;
  highlightRef: Ref<View>;
  /** Um copo em um toque; ausente com restrição hídrica. */
  onAdd?: () => void;
  onOther: () => void;
  onEdit: (entry: DiaryEntry) => void;
  onRemove: (id: string) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <DiaryLine
      testID="diary-water"
      isHeading
      spoken={`Água, ${waterOfGoal(totalMl, goalMl)}`}
      lead={<CupArt />}
      name={<WaterGlasses totalMl={totalMl} goalMl={goalMl} />}
      end={<LineAmount value={totalMl} unit="ml" testID="diary-water-total" />}
      aside={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={onAdd ? `Adicionar ${QUICK_WATER_ML} ml de água` : "Registrar água"}
          onPress={onAdd ?? onOther}
          style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
        >
          <Phosphor name="plus" color={colors.text} />
        </Pressable>
      }
      onSelect={entries.length ? undefined : onOther}
      // Um resultado da busca que é de água abre a lista para mostrar o registro.
      opensFor={highlightId !== null && entries.some((e) => e.id === highlightId)}
      details={entries.map((e) => (
        <View
          key={e.id}
          ref={highlightId === e.id ? highlightRef : undefined}
          style={[styles.waterItem, highlightId === e.id && styles.highlight]}
          testID={`diary-entry-${e.id}`}
        >
          <AppText size={fontSize.md} color={colors.muted}>
            {e.time}
          </AppText>
          <AppText size={fontSize.md} style={styles.fill}>
            {fmtMl(e.amountMl ?? 0)}
          </AppText>
          <WaterButton label={`Editar água das ${e.time}`} icon="pencilSimple" onPress={() => onEdit(e)} />
          <WaterButton label={`Excluir água das ${e.time}`} icon="trash" onPress={() => onRemove(e.id)} />
        </View>
      ))}
      actions={[{ label: "Outro volume", icon: "drop", spoken: "Outro volume de água", onSelect: onOther }]}
    />
  );
}

/** Efeito percebido (SERINGA-07): o nome e a intensidade em pontinhos. Neutro, nunca vermelho ou âmbar. */
function SymptomMark({ symptom }: { symptom: Symptom }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.symptom} testID="diary-symptom">
      <AppText size={fontSize.base} lineHeight={17.5} color={colors.muted}>
        {SYMPTOM_LABELS[symptom.key]}
      </AppText>
      <View style={styles.dots}>
        {INTENSITY_DOTS.map((level) => (
          <View key={level} style={[styles.dot, level <= symptom.intensity && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

/** Bem-estar numa linha (WellbeingRow do web): o rosto da nota, a anotação (ou "Bem") e o sono; os efeitos embaixo. */
export function WellbeingRow({
  entry,
  isHighlighted,
  highlightRef,
  onEdit,
  onRemove,
  onAdd,
}: {
  entry: DiaryEntry;
  isHighlighted: boolean;
  highlightRef: Ref<View>;
  onEdit: () => void;
  onRemove: () => void;
  onAdd: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { rating, symptoms = [], tags = [], sleepHours } = entry;
  const title = wellbeingTitle(entry);
  const mood = rating ? MOOD_LABELS[Math.min(5, Math.max(1, rating)) - 1]! : "";
  const sleep = sleepHours !== undefined ? `${fmtNumber(sleepHours, 1)} h de sono` : "";
  const spoken = [title, mood === title ? "" : mood, entry.time, sleep, ...symptoms.map(symptomText), ...tags].filter(Boolean).join(", ");
  return (
    <DiaryLine
      isHeading
      isHighlighted={isHighlighted}
      highlightRef={highlightRef}
      testID={`diary-entry-${entry.id}`}
      spoken={spoken}
      lead={rating ? <MoodFace rating={rating} size={32} /> : undefined}
      name={title}
      sub={
        symptoms.length || tags.length ? (
          <View style={styles.feelings}>
            {symptoms.map((symptom) => (
              <SymptomMark key={symptom.key} symptom={symptom} />
            ))}
            {tags.map((tag) => (
              <AppText key={tag} size={fontSize.base} lineHeight={17.5} color={colors.muted}>
                {tag}
              </AppText>
            ))}
          </View>
        ) : undefined
      }
      end={sleep ? <LineTime>{sleep}</LineTime> : undefined}
      details={<LineFacts facts={[entry.time, mood === title ? "" : mood].filter(Boolean)} />}
      actions={[
        { label: "Editar", icon: "pencilSimple", spoken: `Editar bem-estar das ${entry.time}`, onSelect: onEdit },
        { label: "Excluir", icon: "trash", spoken: `Excluir bem-estar das ${entry.time}`, onSelect: onRemove },
        { label: "Adicionar", icon: "plus", spoken: "Adicionar outro registro de bem-estar", onSelect: onAdd },
      ]}
    />
  );
}

/** Aplicação registrada em "Calcular dose e registrar" (InjectionRow do web): o remédio, o local e o horário. */
export function InjectionRow({
  entry,
  isHighlighted,
  highlightRef,
  onEdit,
  onRemove,
  onAdd,
}: {
  entry: InjectionEntry;
  isHighlighted: boolean;
  highlightRef: Ref<View>;
  onEdit: () => void;
  onRemove: () => void;
  onAdd: () => void;
}) {
  const colors = useThemeColors();
  const title = injectionTitle(entry);
  const detail = injectionDetail(entry);
  return (
    <DiaryLine
      isHeading
      isHighlighted={isHighlighted}
      highlightRef={highlightRef}
      testID={`diary-entry-${entry.id}`}
      spoken={[title, detail, entry.time].join(", ")}
      lead={<Phosphor name="syringe" size={28} color={colors.text} />}
      name={title}
      sub={detail}
      end={<LineTime>{entry.time}</LineTime>}
      details={entry.notes ? <LineFacts facts={[entry.notes]} /> : undefined}
      actions={[
        { label: "Editar", icon: "pencilSimple", spoken: `Editar aplicação ${title}`, onSelect: onEdit },
        { label: "Excluir", icon: "trash", spoken: `Excluir aplicação ${title}`, onSelect: onRemove },
        { label: "Adicionar", icon: "plus", spoken: "Registrar outra aplicação", onSelect: onAdd },
      ]}
    />
  );
}

const useStyles = makeStyles((colors) => ({
  glasses: { flexDirection: "row", gap: 4, maxWidth: 260 },
  glass: { flexGrow: 1, flexShrink: 1, flexBasis: GLASS.width, minWidth: 0, maxWidth: 22, aspectRatio: GLASS.width / GLASS.height },
  plus: { width: 44, height: 44, marginRight: -7, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  small: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  pressed: { backgroundColor: colors.wash },
  waterItem: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 44 },
  highlight: { backgroundColor: mixColors(colors.sun, colors.bg, 0.4) },
  fill: { flex: 1 },
  feelings: { flexDirection: "row", flexWrap: "wrap", columnGap: 12 },
  symptom: { flexDirection: "row", alignItems: "center", gap: 5 },
  dots: { flexDirection: "row", gap: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: colors.muted },
  dotOn: { borderColor: colors.text, backgroundColor: colors.text },
}));
