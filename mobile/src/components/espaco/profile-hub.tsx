import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { localDate } from "@shared/lib/domain";
import {
  attentionItems,
  PROFILE_HUB_COPY,
  profileSections,
  type AttentionItem,
  type ProfileSectionCard,
} from "@shared/lib/profile-summary";
import { GROUP_ICON } from "@/components/anamnese/icons";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, IconTile } from "@/components/ui";
import { ChevronRight, Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { ProfileSectionSheet } from "./profile-section-sheet";

/** Linha de uma seção, como as do web na folha das respostas. */
const ROW_MIN_HEIGHT = 56;

/** Abre o editor só daquela seção da anamnese. */
function useOpenSection() {
  const router = useRouter();
  return (index: number) => router.push({ pathname: "/anamnese", params: { secao: String(index) } });
}

/** O que pede confirmação, uma linha por assunto (nunca em vermelho): o toque leva à pergunta ou à balança. */
export function ProfileAttention() {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const router = useRouter();
  const openSection = useOpenSection();
  const items = state.profile ? attentionItems(state.profile, localDate()) : [];
  if (!items.length) return null;
  const act = ({ target }: AttentionItem) => (target.kind === "section" ? openSection(target.index) : router.push("/evolucao"));
  return (
    <View style={styles.alerts} testID="profile-attention" role="list" aria-label={PROFILE_HUB_COPY.attention}>
      {items.map((item, i) => (
        <View key={item.key} role="listitem" style={i > 0 && styles.alertLine}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.actionAria}. ${item.text}`}
            onPress={() => act(item)}
            style={({ pressed }) => [styles.alert, pressed && styles.pressed]}
          >
            <Phosphor name={item.target.kind === "measure" ? "ruler" : "warningCircle"} size={24} color={colors.text} />
            <AppText size={fontSize.md} style={styles.grow}>
              {item.short}
            </AppText>
            <Phosphor name="caretRight" size={18} color={colors.inkOff} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** Uma etapa da anamnese: ícone, título e até 3 destaques; o nome acessível começa pelo título. */
function SectionRow({ card, isLast, onPress }: { card: ProfileSectionCard; isLast: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${card.title}. ${card.highlights.join(". ")}.`}
      {...webAttrs({ "aria-haspopup": "dialog" })}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !isLast && styles.rowDivider, pressed && styles.pressed]}
    >
      <IconTile tone={card.tone} size="md" icon={GROUP_ICON[card.icon]} />
      <View style={styles.grow}>
        <AppText heading size={fontSize.md}>
          {card.title}
        </AppText>
        <AppText size={fontSize.base} color={colors.muted} numberOfLines={2}>
          {card.highlights.join(", ")}
        </AppText>
      </View>
      <ChevronRight size={18} color={colors.muted} />
    </Pressable>
  );
}

/**
 * As 7 etapas da anamnese em linhas: o toque abre as respostas da etapa; "Revisar tudo" abre o fluxo inteiro.
 * `onLeave` fecha a folha em volta antes de ir para a anamnese.
 */
export function ProfileSectionList({ onLeave }: { onLeave: () => void }) {
  const styles = useStyles();
  const { state } = useApp();
  const router = useRouter();
  const openSection = useOpenSection();
  const [open, setOpen] = useState<number | null>(null);
  const p = state.profile;
  if (!p) return null;
  const cards = profileSections(p, state.measurements, localDate());
  const reviewAll = () => {
    onLeave();
    router.push("/anamnese");
  };
  return (
    <View testID="profile-hub">
      <View role="list" aria-label={PROFILE_HUB_COPY.title}>
        {cards.map((card, i) => (
          <View key={card.index} role="listitem">
            <SectionRow card={card} isLast={i === cards.length - 1} onPress={() => setOpen(card.index)} />
          </View>
        ))}
      </View>
      <Button label={PROFILE_HUB_COPY.reviewAll} variant="link" onPress={reviewAll} style={styles.review} />
      {open !== null && (
        <ProfileSectionSheet
          index={open}
          onClose={() => setOpen(null)}
          onEdit={(index) => {
            setOpen(null);
            onLeave();
            openSection(index);
          }}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  grow: { flex: 1, minWidth: 0 },
  alerts: { marginTop: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.tableLine },
  alertLine: { borderTopWidth: 1, borderTopColor: colors.tableLine },
  alert: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: ROW_MIN_HEIGHT,
    paddingVertical: 8,
    paddingHorizontal: 0,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  pressed: { backgroundColor: colors.surface2 },
  review: { alignSelf: "flex-start", marginHorizontal: 0, marginBottom: 4 },
}));
