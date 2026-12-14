import { useState } from "react";
import { Pressable, View } from "react-native";
import { goalsForDate, localDate, localTime, uid } from "@shared/lib/domain";
import { visibleTags } from "@shared/lib/symptoms";
import { shouldShowTreatment } from "@shared/lib/treatment";
import { waterPreview } from "@shared/lib/water-entry";
import { diarySchema, type DiaryEntry, type Symptom } from "@shared/types";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, Field, TextField } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { WaterAmount } from "./water-amount";
import { SymptomPicker } from "./symptom-picker";
import { MoodPicker, SleepChips, TagChips } from "./wellbeing-fields";
import { WhenFields, WhenRow, whenText } from "./when-row";

type Props = { type: "agua" | "bem_estar"; onDone: () => void; entry?: DiaryEntry };

/** "7,5" e "7.5" viram 7,5 h; vazio fica sem sono informado. */
const parseHours = (text: string) => (text === "" ? undefined : Number(text.replace(",", ".")));

/** Relógio e lápis ao lado de "Salvar": abrem a data com o horário e a observação. */
function WaterTool({ icon, size, label, isOpen, onPress }: { icon: "clock" | "pencilSimple"; size: number; label: string; isOpen: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: isOpen }}
      {...webAttrs({ "aria-expanded": isOpen })}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, (isOpen || pressed) && styles.toolOn]}
    >
      <Phosphor name={icon} size={size} color={colors.text} />
    </Pressable>
  );
}

/**
 * Folhas de água e de bem-estar (HOJE-03, HOJE-07). Água: o copo que enche, o número grande e "Salvar"; o relógio e o
 * lápis ao lado abrem data, horário e observação. Bem-estar: rostos de 48 px, sono em chips e marcadores; data e
 * horário em "Hoje · agora ▸ alterar". Grava no diário com o mesmo esquema do web.
 */
export function QuickEntryForm({ type, onDone, entry }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, date, commit } = useApp();
  const [day, setDay] = useState(entry?.date ?? date);
  const [time, setTime] = useState(entry?.time ?? localTime());
  const [isTimeTouched, setTimeTouched] = useState(Boolean(entry));
  const [amount, setAmount] = useState(String(entry?.amountMl ?? 250));
  const [rating, setRating] = useState(entry?.rating ?? 3);
  const [tags, setTags] = useState<string[]>(entry?.tags ?? []);
  const [symptoms, setSymptoms] = useState<Symptom[]>(entry?.symptoms ?? []);
  // Efeitos percebidos (SERINGA-07): com tratamento no perfil ou num registro que já os tem.
  const showsSymptoms =
    (state.profile !== null && shouldShowTreatment(state.profile, state.injections)) ||
    (entry?.symptoms?.length ?? 0) > 0;
  const [description, setDescription] = useState(entry?.description ?? "");
  const [sleep, setSleep] = useState(entry?.sleepHours?.toString() ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [isWhenOpen, setWhenOpen] = useState(false);
  const [isNoteOpen, setNoteOpen] = useState(Boolean(entry?.description));
  const isNow = !isTimeTouched && day === localDate();
  const when = {
    day,
    time,
    onDay: setDay,
    onTime: (next: string) => {
      setTimeTouched(true);
      setTime(next);
    },
  };

  // Como fica o total do dia antes de salvar; editando, o volume antigo sai da conta.
  const preview =
    type === "agua"
      ? waterPreview({
          diary: state.diary,
          date: day,
          today: localDate(),
          amountMl: Number(amount),
          entryId: entry?.id,
          goalMl: goalsForDate(state, day).water,
        })
      : null;

  const save = async () => {
    setError("");
    const now = new Date().toISOString();
    const result = diarySchema.safeParse({
      id: entry?.id ?? uid(),
      userId: state.userId,
      date: day,
      time,
      createdAt: entry?.createdAt ?? now,
      updatedAt: now,
      type,
      title: type === "agua" ? "Água" : "Bem-estar",
      description,
      ...(type === "agua"
        ? { amountMl: Number(amount) }
        : {
            rating,
            sleepHours: parseHours(sleep),
            tags: tags.length ? tags : undefined,
            symptoms: symptoms.length ? symptoms : undefined,
          }),
    });
    if (!result.success || day > localDate()) {
      setError("Confira a data e os valores informados.");
      return;
    }
    setBusy(true);
    const ok = await commit(
      (s) => ({ ...s, diary: [...s.diary.filter((d) => d.id !== result.data.id), result.data] }),
      "Registro salvo.",
    );
    setBusy(false);
    if (ok) onDone();
  };

  return (
    <View style={styles.form}>
      {type === "agua" ? (
        <WaterAmount value={amount} preview={preview} onChange={setAmount} />
      ) : (
        <>
          <MoodPicker value={rating} onChange={setRating} />
          {showsSymptoms && <SymptomPicker value={symptoms} onChange={setSymptoms} />}
          <SleepChips value={sleep} onChange={setSleep} />
          <TagChips tags={tags} onChange={setTags} options={visibleTags(showsSymptoms, tags)} />
        </>
      )}
      {/* Observação e horário do registro de água só aparecem quando a pessoa pede, pelos ícones ao lado de "Salvar". */}
      {type === "bem_estar" || isNoteOpen ? (
        <Field label="Observações (opcional)">
          <TextField multiline maxLength={2000} value={description} onChangeText={setDescription} accessibilityLabel="Observações" />
        </Field>
      ) : null}
      {type === "bem_estar" ? <WhenRow isNow={isNow} {...when} /> : null}
      {type === "agua" && isWhenOpen ? <WhenFields {...when} /> : null}
      {type === "agua" && !isWhenOpen && !isNow ? (
        <AppText size={fontSize.md} color={colors.muted} align="center">
          {whenText({ day, time, isNow })}
        </AppText>
      ) : null}
      {error ? (
        <AppText size={fontSize.base} color={colors.errorText} accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      {type === "agua" ? (
        <View style={styles.foot}>
          <WaterTool
            icon="clock"
            size={28}
            label={`Data e horário: ${whenText({ day, time, isNow })}`}
            isOpen={isWhenOpen}
            onPress={() => setWhenOpen(!isWhenOpen)}
          />
          <WaterTool icon="pencilSimple" size={27} label="Observações" isOpen={isNoteOpen} onPress={() => setNoteOpen(!isNoteOpen)} />
          <Button label={busy ? "Salvando…" : "Salvar"} busy={busy} onPress={() => void save()} style={styles.save} />
        </View>
      ) : (
        <Button label={busy ? "Salvando…" : "Salvar registro"} busy={busy} onPress={() => void save()} wide />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  form: { gap: 18 },
  foot: { flexDirection: "row", alignItems: "center", gap: 6 },
  tool: { width: 50, height: 54, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  toolOn: { backgroundColor: colors.waterWash },
  save: { flex: 1, minHeight: 54 },
}));
