import { useState } from "react";
import { askIsAllergy, askQuestion, askTold, confirmAsk, dropAsk, undoRecord } from "../../lib/chat-ask";
import { useApp } from "../../lib/context";
import { localDate, uid } from "../../lib/domain";
import { sectionIndexOf } from "../../lib/profile-summary";
import type { ChatAsk, ChatMessage } from "../../types";
import { Phosphor } from "../icons";
import { useBodyNumbersHidden } from "../useBodyNumbersHidden";
import { Balloon } from "./Balloon";

/**
 * A pergunta que ficou aberta na conversa, no lugar da fala do dia: responder aqui vale o mesmo que responder lá, e o
 * registro fica com a hora em que a pessoa contou. O lápis abre a conversa para corrigir.
 */
export function OpenAsk({ message, ask }: { message: ChatMessage; ask: ChatAsk }) {
  const { commit, notify, navigate, openAnamneseSection } = useApp();
  const hideBody = useBodyNumbersHidden();
  const [isBusy, setBusy] = useState(false);
  const today = localDate();
  const { id } = message;
  const title = askQuestion(ask, today, hideBody);

  const answer = async (change: Parameters<typeof commit>[0]): Promise<ChatMessage | null> => {
    if (isBusy) return null;
    setBusy(true);
    const done: { message: ChatMessage | null } = { message: null };
    await commit((s) => {
      const next = change(s);
      done.message = next === s ? null : (next.messages.find((m) => m.id === id) ?? null);
      return next;
    }, "");
    setBusy(false);
    return done.message;
  };
  const confirm = async () => {
    const saved = await answer((s) => confirmAsk(s, id, { now: new Date(), uid }));
    if (!saved) return notify("Não foi possível anotar. Abra a conversa e confira.", "warning");
    const index = (saved.turn?.records?.length ?? 1) - 1;
    notify(saved.text, "success", {
      label: "Desfazer",
      onAction: () => void commit((s) => undoRecord(s, id, index, new Date()), "Registro desfeito."),
    });
  };
  const drop = async () => {
    if (await answer((s) => dropAsk(s, id))) notify("Certo, não anotei.", "info");
  };
  const tellAllergy = async () => {
    if (await answer((s) => askIsAllergy(s, id))) openAnamneseSection(Math.max(0, sectionIndexOf("allergies")));
  };

  return (
    <section className="open-ask" data-testid="open-ask" aria-labelledby="open-ask-title">
      <Balloon id="open-ask-title" voice={{ key: `pergunta:${id}`, text: title }} />
      <p className="open-ask-told">{askTold(message, today)}</p>
      <div className="open-ask-actions">
        {ask.kind === "gosto" ? (
          <>
            <button type="button" className="table-pill" disabled={isBusy} onClick={() => void confirm()}>
              É só gosto
            </button>
            <button type="button" className="table-pill" disabled={isBusy} onClick={() => void tellAllergy()}>
              É alergia
            </button>
          </>
        ) : (
          <>
            <button type="button" className="table-pill is-main" disabled={isBusy} onClick={() => void confirm()}>
              <Phosphor name="check" size={22} />
              Anotar
            </button>
            <button type="button" className="table-pill" aria-label="Corrigir na conversa" onClick={() => navigate("agente")}>
              <Phosphor name="pencilSimple" size={22} />
            </button>
            <button type="button" className="table-pill" aria-label="Não é isso" disabled={isBusy} onClick={() => void drop()}>
              <Phosphor name="x" size={22} />
            </button>
          </>
        )}
      </div>
    </section>
  );
}
