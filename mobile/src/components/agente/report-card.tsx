import { ChevronDown, Eye, ShieldCheck, Stethoscope, ThumbsUp, Utensils, type AppIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  describeAgentMetaFull,
  describeAgentMetaShort,
  type ProfileReport,
  type ReportSection,
  type ReportSectionKey,
} from "@shared/lib/agent-presentation";
import type { AgentMeta } from "@shared/types";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { QuickReplies } from "./chat-blocks";

const SECTION_ICON: Record<ReportSectionKey, AppIcon> = {
  well: ThumbsUp,
  attention: Eye,
  suggestions: Utensils,
  talk: Stethoscope,
};

/** Uma seção do relatório: linha com ícone, título, contagem e seta; itens com ponto ou chips. */
function Section({ section, isOpen, onToggle }: { section: ReportSection; isOpen: boolean; onToggle: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const Icon = SECTION_ICON[section.key];
  const count = section.items.length;
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${section.title}, ${count} ${count === 1 ? "item" : "itens"}`}
        accessibilityState={{ expanded: isOpen }}
        {...webAttrs({ "aria-expanded": isOpen })}
        onPress={onToggle}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <Icon size={22} color={colors.text} />
        <AppText size={fontSize.lg} style={styles.title}>
          {section.title}
        </AppText>
        <AppText size={fontSize.md} color={colors.muted} style={styles.tabular}>
          {count}
        </AppText>
        {/* A rotação vai no View, não no SVG: no export web o SVG girado some. */}
        <View style={isOpen ? styles.chevronOpen : undefined}>
          <ChevronDown size={16} color={colors.muted} />
        </View>
      </Pressable>
      {isOpen && section.key === "suggestions" ? (
        <View style={styles.chips}>
          {section.items.map((item, index) => (
            <View key={index} style={styles.chip}>
              <AppText size={fontSize.md}>
                {item}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      {isOpen && section.key !== "suggestions" ? (
        <View style={styles.items} role="list">
          {section.items.map((item, index) => (
            <View key={index} style={styles.item} role="listitem">
              <View style={styles.dot} />
              <AppText size={fontSize.md} style={styles.itemText}>
                {item}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Resposta ao "Analisar meu perfil" como cartão (ReportCard do web, conceito 05): linha "Análise do perfil" com a
 * hora, a síntese como título, as 4 seções recolhíveis (a primeira aberta) com ícone, itens com ponto
 * ou chips, e o rodapé com a revisão automática. Só desenha o que os blocos já limpos trazem.
 */
export function ReportCard({
  report,
  time,
  meta,
  isLatest,
  onSuggestion,
}: {
  report: ProfileReport;
  time: string;
  meta: AgentMeta | undefined;
  isLatest: boolean;
  onSuggestion: (text: string) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [open, setOpen] = useState(() => report.sections.map((_, index) => index === 0));
  const toggle = (index: number) => setOpen((current) => current.map((value, i) => (i === index ? !value : value)));
  return (
    <>
      <View style={styles.card} testID="report-card" role="group" aria-label={`Análise do perfil: ${report.summary}`}>
        <View style={styles.head}>
          <View style={styles.kicker}>
            <AppText size={fontSize.base} color={colors.muted}>
              Análise do perfil
            </AppText>
            <AppText size={fontSize.base} color={colors.muted} style={styles.tabular}>
              {time}
            </AppText>
          </View>
          <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
            {report.summary}
          </AppText>
        </View>
        <View style={styles.sections}>
          {report.sections.map((section, index) => (
            <Section key={section.key} section={section} isOpen={open[index] ?? false} onToggle={() => toggle(index)} />
          ))}
        </View>
        {meta ? (
          <View style={styles.foot} accessible accessibilityLabel={describeAgentMetaFull(meta)}>
            <ShieldCheck size={14} color={colors.muted} />
            <AppText size={fontSize.sm} color={colors.muted} style={styles.shrink}>
              {describeAgentMetaShort(meta)}
            </AppText>
          </View>
        ) : null}
      </View>
      {isLatest ? <QuickReplies suggestions={report.suggestions} options={[]} onSuggestion={onSuggestion} /> : null}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12 },
  head: { gap: 8, minWidth: 0 },
  kicker: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },

  tabular: { fontVariant: ["tabular-nums"] },
  sections: { minWidth: 0 },
  section: { minWidth: 0, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  /** Linha de 48 px (toque), tile de 32 px, título de 15 px, contagem e seta. */
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6 },
  rowPressed: { opacity: 0.7 },

  title: { flex: 1, minWidth: 0 },

  chevronOpen: { transform: [{ rotate: "180deg" }] },
  /** Itens de 13 px alinhados ao título, com o ponto na cor do tom da seção. */
  items: { gap: 8, marginLeft: 34, marginBottom: 14 },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 8, minWidth: 0 },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 10, backgroundColor: colors.inkOff },
  itemText: { flex: 1, minWidth: 0 },
  /** "Sugestões para os próximos dias": chips em menta que quebram linha. */
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  chip: {
    maxWidth: "100%",
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.surface2,
  },
  foot: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  shrink: { flexShrink: 1 },
}));
