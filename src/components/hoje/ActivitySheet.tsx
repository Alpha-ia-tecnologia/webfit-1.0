import { useState } from "react";
import {
  ACTIVITY_COPY,
  parseActiveKcal,
  readingFor,
  removeReading,
  saveReading,
} from "../../lib/activity";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/domain";
import type { ActivityReading } from "../../types";
import { Field, Modal } from "../UI";

/** Folha "Kcal do relógio": o número do dia (hoje ou um dia anterior), para registrar, corrigir ou excluir. */
export function ActivitySheet({ today, onClose }: { today: string; onClose: () => void }) {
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
              !removed || readingFor(s.activityReadings, day)
                ? s
                : saveReading(s, day, removed.activeKcal, removed.updatedAt),
            ACTIVITY_COPY.restored,
          ),
      },
    );
    onClose();
  };
  return (
    <Modal title={ACTIVITY_COPY.sheetTitle} onClose={onClose}>
      <form
        className="stack"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const activeKcal = parseActiveKcal(text);
          if (activeKcal === null) return setError(ACTIVITY_COPY.invalid);
          if (!day || day > localDate()) return setError(ACTIVITY_COPY.future);
          setBusy(true);
          const isSaved = await commit(
            (s) => saveReading(s, day, activeKcal, new Date().toISOString()),
            ACTIVITY_COPY.saved,
          );
          setBusy(false);
          if (isSaved) onClose();
        }}
      >
        <Field label={ACTIVITY_COPY.field} hint={ACTIVITY_COPY.hint} error={error}>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={5}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
        </Field>
        <Field label="Data">
          <input type="date" required max={today} value={day} onChange={(e) => changeDay(e.target.value)} />
        </Field>
        <p className="notice">{ACTIVITY_COPY.separate}</p>
        <button className="btn" disabled={isBusy}>
          {isBusy ? "Salvando…" : "Salvar leitura"}
        </button>
        {saved && (
          <button type="button" className="text-btn" onClick={remove}>
            Excluir leitura
          </button>
        )}
      </form>
    </Modal>
  );
}
