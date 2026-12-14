import type { InjectionCardModel } from "../../lib/treatment";
import { Modal } from "../UI";
import { InjectionCard } from "./InjectionCard";

/** A caneta, aberta pelo ícone do Hoje: a próxima dose estimada, a última aplicação e o local sugerido. */
export function PenSheet({
  model,
  onOpen,
  onRegister,
  onMood,
  onClose,
}: {
  model: InjectionCardModel;
  onOpen: () => void;
  onRegister: () => void;
  onMood: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Medicação injetável" className="mesa-sheet pen-sheet" onClose={onClose}>
      <InjectionCard model={model} onOpen={onOpen} onRegister={onRegister} onMood={onMood} />
    </Modal>
  );
}
