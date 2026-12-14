import { useState } from "react";
import { View } from "react-native";
import { AGENT_REVIEW_NOTE } from "@shared/lib/agent-presentation";
import { insightTitle, type DayInsight, type InsightSheetAction } from "@shared/lib/day";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, Button } from "@/components/ui";
import { useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { Balloon, type Voice } from "./balloon";
import { SaySheet } from "./say-line";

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
 * A fala do dia e a única voz proativa do Hoje (NextStepCard do web). Na tela fica só o balão; tocar nele abre os
 * motivos, a resposta de um toque e a pergunta ao agente. Tudo calculado localmente (lib/day.ts).
 */
export function NextStepCard({ insight, voice, onSpoken, onAction, onAsk, onSheetAction, onDismiss }: Props) {
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(false);
  const title = insightTitle(insight);
  const { action, sheet } = insight;
  const leadsToAgent = action?.kind === "agent" || action?.kind === "chat";
  return (
    <View testID="next-step">
      <Balloon voice={voice} onSpoken={onSpoken} onOpen={() => setOpen(true)} testID="next-step-title" />
      <SaySheet
        isOpen={isOpen}
        title={sheet?.title ?? title}
        chips={insight.chipItems}
        note={sheet?.tone === "agent" ? `Resposta de IA · ${AGENT_REVIEW_NOTE}` : undefined}
        onSheetAction={onSheetAction}
        onDismiss={onDismiss}
        onClose={() => setOpen(false)}
        actions={(then) => (
          <>
            {action && <Button label={action.label} wide onPress={then(onAction)} testID="say-action" />}
            {/* Com um passo na hora, o botão principal é dele; a ação do recado ou do sinal vem em seguida. */}
            {sheet?.action && sheet.action.label !== action?.label && (
              <Button label={sheet.action.label} variant="secondary" wide onPress={then(() => onSheetAction(sheet.action!))} />
            )}
            {!leadsToAgent && !sheet?.action && <Button label="Perguntar ao agente" variant="secondary" wide onPress={then(onAsk)} />}
            {sheet?.dismiss && (
              <Button label={sheet.dismiss.label} variant="text" wide onPress={then(() => onDismiss(sheet.dismiss!.key))} testID="say-dismiss" />
            )}
          </>
        )}
      >
        {/* Quem fala só aparece quando é o recado escrito pelo agente; o resumo do app dispensa a etiqueta. */}
        <AppText size={fontSize.base} color={colors.muted} style={insight.source !== "comment" && srOnly} testID="next-step-kicker">
          {insight.kicker}
        </AppText>
        {sheet ? (
          <AppText size={fontSize.lg} lineHeight={23.8}>
            {sheet.body}
          </AppText>
        ) : null}
      </SaySheet>
    </View>
  );
}
