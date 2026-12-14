import { CalendarClock } from "../icons";
import { useApp } from "../../lib/context";
import { localDate, withMeasurements } from "../../lib/domain";
import { nextWeighIn } from "../../lib/evolution";
import { weighInRows } from "../../lib/measures";
import type { Measurement } from "../../types";
import { Modal } from "../UI";
import { WeighInList } from "./WeighInList";

/**
 * Folha "Pesagens": a próxima (sem cobrança) e todas as pesagens em linhas, com excluir e desfazer. Perfil calmo vê só
 * o peso, sem variação; com os números do corpo ocultos, nem ele.
 */
export function WeighInsSheet({ calm, hidden, onClose }: { calm: boolean; hidden: boolean; onClose: () => void }) {
  const { state, commit, notify } = useApp();
  const today = localDate();
  const next = nextWeighIn(state, today);
  const first = state.measurements.reduce((a, m) => (m.date < a ? m.date : a), today);
  const rows = weighInRows(state.measurements, first, today, calm || hidden);
  const restore = async (m: Measurement) => {
    // Uma medição por data: se outra foi registrada no mesmo dia, ela prevalece.
    let restored = false;
    await commit((s) => {
      if (s.measurements.some((v) => v.id === m.id || v.date === m.date)) return s;
      restored = true;
      return withMeasurements(s, [...s.measurements, m], today);
    });
    notify(
      restored ? "Medição restaurada." : "Já existe uma medição nessa data; a anterior não foi restaurada.",
      restored ? "success" : "info",
    );
  };
  const remove = (id: string) => {
    const m = state.measurements.find((v) => v.id === id);
    if (!m) return;
    void commit(
      (s) => withMeasurements(s, s.measurements.filter((v) => v.id !== id), today),
      "Medição excluída.",
      { label: "Desfazer", onAction: () => void restore(m) },
    );
  };
  return (
    <Modal title="Pesagens" onClose={onClose} className="evol-sheet weighins-sheet">
      {next && (
        <p className={`journey-next ${next.status}`} data-testid="journey-next">
          <CalendarClock size={18} aria-hidden="true" />
          {next.label}
        </p>
      )}
      <WeighInList rows={rows} canRemove={state.measurements.length > 1} onRemove={remove} hidden={hidden} />
    </Modal>
  );
}
