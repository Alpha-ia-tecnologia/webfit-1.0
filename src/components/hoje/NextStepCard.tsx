import { useState } from "react";
import { AGENT_REVIEW_NOTE } from "../../lib/agent-presentation";
import { insightTitle, type DayInsight, type InsightSheetAction, type InsightSheetModel } from "../../lib/day";
import { InsightSheet } from "../signals/InsightSheet";
import { Modal } from "../UI";
import { Balloon, type Voice } from "./Balloon";
import { SayNotes } from "./SayLine";

type Props = {
  insight: DayInsight;
  /** O que o balão diz agora: a frase do momento ou o comentário do que acabou de ser registrado. */
  voice: Voice;
  onSpoken: () => void;
  onAction: () => void;
  onAsk: () => void;
  /** Ação escolhida numa folha (pergunta pronta, abrir a conversa, "Como calculamos"). */
  onSheetAction: (action: InsightSheetAction) => void;
  /** Dispensar um sinal por 3 dias ou o recado de hoje (chave de signalDismissals). */
  onDismiss: (key: string) => void;
};

/**
 * A fala do dia e a única voz proativa do Hoje. Na tela fica só o balão; tocar nele abre os motivos, a resposta de um
 * toque e a pergunta ao agente. Tudo calculado localmente (lib/day.ts).
 */
export function NextStepCard({ insight, voice, onSpoken, onAction, onAsk, onSheetAction, onDismiss }: Props) {
  const [isOpen, setOpen] = useState(false);
  /** Folha de um dos motivos, aberta por cima da folha da frase. */
  const [note, setNote] = useState<InsightSheetModel | null>(null);
  const title = insightTitle(insight);
  const { action, sheet } = insight;
  const leadsToAgent = action?.kind === "agent" || action?.kind === "chat";
  const close = () => {
    setNote(null);
    setOpen(false);
  };
  const then = (run: () => void) => () => {
    close();
    run();
  };
  return (
    <section className="next-step" data-testid="next-step" data-source={insight.source} aria-labelledby="next-step-title">
      <Balloon id="next-step-title" voice={voice} onSpoken={onSpoken} onOpen={() => setOpen(true)} />
      {isOpen && (
        <Modal title={sheet?.title ?? title} className="say-sheet" onClose={close}>
          <div className="say-body" data-testid="say-sheet" data-insight={sheet?.id}>
            <p className={insight.source === "comment" ? "say-kicker" : "sr-only"}>{insight.kicker}</p>
            {sheet && <p>{sheet.body}</p>}
            <SayNotes chips={insight.chipItems} onOpen={setNote} />
          </div>
          <div className="say-actions">
            {action && (
              <button type="button" className="btn" onClick={then(onAction)}>
                {action.label}
              </button>
            )}
            {/* Com um passo na hora, o botão principal é dele; a ação do recado ou do sinal vem em seguida. */}
            {sheet?.action && sheet.action.label !== action?.label && (
              <button type="button" className="btn-secondary" onClick={then(() => onSheetAction(sheet.action!))}>
                {sheet.action.label}
              </button>
            )}
            {!leadsToAgent && !sheet?.action && (
              <button type="button" className="btn-secondary" onClick={then(onAsk)}>
                Perguntar ao agente
              </button>
            )}
            {sheet?.dismiss && (
              <button type="button" className="text-btn" onClick={then(() => onDismiss(sheet.dismiss!.key))}>
                {sheet.dismiss.label}
              </button>
            )}
          </div>
          {sheet?.tone === "agent" && <p className="say-kicker">Resposta de IA · {AGENT_REVIEW_NOTE}</p>}
        </Modal>
      )}
      {note && (
        <InsightSheet
          sheet={note}
          onAction={(chosen) => then(() => onSheetAction(chosen))()}
          onDismiss={(key) => {
            setNote(null);
            onDismiss(key);
          }}
          onClose={() => setNote(null)}
        />
      )}
    </section>
  );
}
