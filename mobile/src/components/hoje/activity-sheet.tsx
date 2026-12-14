import { useState } from "react";
import { View } from "react-native";
import { ACTIVITY_COPY, parseActiveKcal, readingFor, removeReading, saveReading } from "@shared/lib/activity";
import { localDate } from "@shared/lib/domain";
import type { ActivityReading } from "@shared/types";
import { Button, DateField, Field, Notice, Sheet, TextField } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles } from "@/theme/theme";

/** Formulário da folha "Kcal do relógio"; montado a cada abertura, começa pela leitura de hoje. */
function ActivityForm({ today, onDone }: { today: string; onDone: () => void }) {
  const styles = useStyles();
  const { state, commit } = useApp();
  const textFor = (date: string) => String(readingFor(state.activityReadings, date)?.activeKcal ?? "");
  const [day, setDay] = useState(today);
  const [text, setText] = useState(() => textFor(today));
  const [error, setError] = useState("");
  const [isBusy, setBusy] = useState(false);
  const saved = readingFor(state.activityReadings, day);
  const changeDay = (next: string) => {
    setDay(next);
    setText(textFor(next));
    setError("");
  };
  const save = async () => {
    const activeKcal = parseActiveKcal(text);
    if (activeKcal === null) return setError(ACTIVITY_COPY.invalid);
    if (!day || day > localDate()) return setError(ACTIVITY_COPY.future);
    setBusy(true);
    const isSaved = await commit((s) => saveReading(s, day, activeKcal, new Date().toISOString()), ACTIVITY_COPY.saved);
    setBusy(false);
    if (isSaved) onDone();
  };
  /** "Desfazer" devolve a leitura como estava no momento da exclusão (lida dentro do commit). */
  const remove = () => {
    let removed: ActivityReading | null = null;
    void commit(
      (s) => {
        removed = readingFor(s.activityReadings, day);
        return removeReading(s, day);
      },
      ACTIVITY_COPY.removed,
      {
        label: "Desfazer",
        onAction: () =>
          void commit(
            (s) =>
              !removed || readingFor(s.activityReadings, day) ? s : saveReading(s, day, removed.activeKcal, removed.updatedAt),
            ACTIVITY_COPY.restored,
          ),
      },
    );
    onDone();
  };
  return (
    <View style={styles.form}>
      <Field label={ACTIVITY_COPY.field} hint={ACTIVITY_COPY.hint} error={error}>
        <TextField
          value={text}
          onChangeText={(next) => {
            setText(next);
            setError("");
          }}
          keyboardType="number-pad"
          autoComplete="off"
          maxLength={5}
          invalid={error !== ""}
          accessibilityLabel={ACTIVITY_COPY.field}
        />
      </Field>
      <View style={styles.date}>
        <DateField label="Data" value={day} max={today} onChange={changeDay} />
      </View>
      <Notice>{ACTIVITY_COPY.separate}</Notice>
      <Button label={isBusy ? "Salvando…" : "Salvar leitura"} busy={isBusy} onPress={() => void save()} wide />
      {saved && <Button label="Excluir leitura" variant="text" onPress={remove} />}
    </View>
  );
}

/** Folha "Kcal do relógio" (ActivitySheet do web): o número do dia, para registrar, corrigir ou excluir. */
export function ActivitySheet({ visible, today, onClose }: { visible: boolean; today: string; onClose: () => void }) {
  return (
    <Sheet visible={visible} title={ACTIVITY_COPY.sheetTitle} onClose={onClose}>
      {visible && <ActivityForm today={today} onDone={onClose} />}
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  form: { gap: 18 },
  /** O campo de data cresce na horizontal: a linha própria evita que ele estique na vertical. */
  date: { flexDirection: "row" },
}));
