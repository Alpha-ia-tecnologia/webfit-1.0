import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Cpu,
  FileText,
  ListChecks,
  Lock,
  Ruler,
  ShieldCheck,
  Syringe,
  type AppIcon,
} from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  agentContextChips,
  providerLabel,
  type AiProviders,
  type ContextChip,
} from "@shared/lib/agent-presentation";
import { AI_SHARE } from "@shared/lib/consent";
import type { AppState } from "@shared/types";
import { AppText, Button, Sheet } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const CHIP_ICON: Record<ContextChip["key"], AppIcon> = {
  anamnese: ClipboardList,
  diario: BookOpen,
  medidas: Ruler,
  combinados: ListChecks,
  doses: Syringe,
  exames: FileText,
};

function Chip({ chip, isOn }: { chip: ContextChip; isOn: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const Icon = CHIP_ICON[chip.key];
  return (
    <View
      accessible
      accessibilityLabel={`${chip.label}: ${chip.detail}`}
      style={styles.chip}
    >
      <Icon size={22} color={isOn ? colors.text : colors.inkOff} />
      <View style={styles.chipCopy}>
        <AppText size={fontSize.lg} color={isOn ? colors.text : colors.muted} numberOfLines={1}>
          {chip.label}
        </AppText>
        <AppText size={fontSize.base} color={colors.muted} numberOfLines={2}>
          {chip.detail}
        </AppText>
      </View>
    </View>
  );
}

/** Como filho do painel, a lista só é calculada enquanto o Modal mostra o conteúdo. */
function ContextChips({ state, consent }: { state: AppState; consent: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      {agentContextChips(state).map((chip) => (
        <Chip key={chip.key} chip={chip} isOn={chip.active && consent} />
      ))}
    </View>
  );
}

/**
 * "O que o agente considera": linhas com estado; os textos integrais continuam no detalhe.
 * A tela remonta o painel a cada abertura (como o Modal do web), então o detalhe volta fechado.
 */
export function ContextSheet({
  visible,
  state,
  providers,
  onClose,
  onManage,
}: {
  visible: boolean;
  state: AppState;
  providers: AiProviders | null;
  onClose: () => void;
  onManage: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isMoreOpen, setMoreOpen] = useState(false);
  const consent = !!state.profile?.consentAi;
  const Chevron = isMoreOpen ? ChevronUp : ChevronDown;
  return (
    <Sheet visible={visible} title="O que o agente considera" onClose={onClose}>
      <AppText size={fontSize.base} color={colors.muted}>
        {consent
          ? "Enviado só quando você pede uma resposta."
          : "Compartilhamento desativado: nada é enviado à IA."}
      </AppText>
      {/* Sem depender de `visible`: nada some antes do fim do fade de saída. */}
      <ContextChips state={state} consent={consent} />
      <View style={styles.line}>
        <Cpu size={18} color={colors.text} />
        <AppText size={fontSize.md} style={styles.grow}>
          Processado por {providerLabel(providers)}
        </AppText>
      </View>
      <View style={styles.more}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isMoreOpen }}
          aria-expanded={isMoreOpen}
          onPress={() => setMoreOpen(!isMoreOpen)}
          style={styles.moreToggle}
        >
          <AppText size={fontSize.md}>
            Detalhes do compartilhamento
          </AppText>
          <Chevron size={16} color={colors.text} />
        </Pressable>
        {isMoreOpen ? (
          <>
            <AppText size={fontSize.md}>
              Ao solicitar uma resposta, o contexto pode incluir suas respostas
              de saúde e rotina, registros dos últimos sete dias, medições,
              combinados, doses dos últimos 30 dias e informações de exames. Nome e
              nascimento são removidos dos campos estruturados. Evite
              identificadores em mensagens e arquivos.
            </AppText>
            <AppText size={fontSize.md}>
              {AI_SHARE.receiver} {AI_SHARE.voice} Você pode desativar o
              compartilhamento em Meu espaço.
            </AppText>
          </>
        ) : null}
      </View>
      {/* A linha de revisão saiu da barra do chat (conceito 05) e mora aqui. */}
      <View style={styles.line}>
        <ShieldCheck size={18} color={colors.text} />
        <AppText size={fontSize.md} style={styles.grow}>
          {consent ? "Revisão automática, sem revisão humana · apoio educativo" : "Contexto não compartilhado com a IA"}
        </AppText>
      </View>
      <View style={styles.line}>
        <Lock size={18} color={colors.text} />
        <AppText size={fontSize.md} style={styles.grow}>
          Seu contexto: sem nome nem data de nascimento.
        </AppText>
      </View>
      <Button
        label="Gerenciar em Meu espaço"
        variant="secondary"
        onPress={onManage}
      />
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { minWidth: 0 },

  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 60,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },

  chipCopy: { flex: 1, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1 },

  more: { gap: 8 },
  moreToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    // 44 pt de toque; a margem negativa mantém o espaçamento visual de antes.
    minHeight: 44,
    marginVertical: -6,
  },
}));
