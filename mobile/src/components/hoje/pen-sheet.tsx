import type { InjectionCardModel } from "@shared/lib/treatment";
import { FlatCards, Sheet } from "@/components/ui";
import { InjectionCard } from "./injection-card";

/**
 * A caneta, aberta pelo ícone do Hoje (PenSheet do web): a próxima dose estimada, a última aplicação e o local sugerido.
 * `onDismiss`: a folha terminou de sair (o iOS só abre outra depois disso).
 */
export function PenSheet({
  visible,
  model,
  onOpen,
  onRegister,
  onMood,
  onClose,
  onDismiss,
}: {
  visible: boolean;
  model: InjectionCardModel;
  onOpen: () => void;
  onRegister: () => void;
  onMood: () => void;
  onClose: () => void;
  onDismiss: () => void;
}) {
  return (
    <Sheet visible={visible} title="Medicação injetável" isBare onClose={onClose} onDismiss={onDismiss}>
      {visible && (
        <FlatCards>
          <InjectionCard model={model} onOpen={onOpen} onRegister={onRegister} onMood={onMood} />
        </FlatCards>
      )}
    </Sheet>
  );
}
