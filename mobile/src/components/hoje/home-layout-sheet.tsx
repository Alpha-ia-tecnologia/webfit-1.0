import { ArrowDown, ArrowUp, Phosphor } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  moveHomeSection,
  parseHomeLayout,
  serializeHomeLayout,
  toggleHomeSection,
  type HomeSection,
  type HomeSectionKey,
} from "@shared/lib/home-layout";
import { isHomeRow } from "@shared/lib/home-tools";
import { AppText, Button, IconButton, Sheet, Switch } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

type EditorProps = {
  unavailable: readonly HomeSectionKey[];
  onClose: () => void;
};

function SectionRow({
  section,
  isFirst,
  isLast,
  onToggle,
  onMove,
}: {
  section: HomeSection;
  isFirst: boolean;
  isLast: boolean;
  onToggle: () => void;
  onMove: (delta: -1 | 1) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.row} testID={`home-layout-${section.key}`}>
      <Switch
        accessibilityLabel={`Mostrar ${section.label}`}
        value={!section.isHidden}
        onValueChange={onToggle}
      />
      <AppText
        size={fontSize.lg}
        color={section.isHidden ? colors.muted : colors.text}
        style={[styles.name, section.isHidden && styles.nameHidden]}
      >
        {section.label}
      </AppText>
      <View style={styles.moves}>
        <IconButton icon={ArrowUp} iconSize={16} accessibilityLabel={`Subir ${section.label}`} disabled={isFirst} onPress={() => onMove(-1)} />
        <IconButton icon={ArrowDown} iconSize={16} accessibilityLabel={`Descer ${section.label}`} disabled={isLast} onPress={() => onMove(1)} />
      </View>
    </View>
  );
}

/** Lista editável; montada a cada abertura, começa sempre na ordem salva. */
function LayoutEditor({ unavailable, onClose }: EditorProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, commit } = useApp();
  const [sections, setSections] = useState<HomeSection[]>(() => parseHomeLayout(state.profile?.homeLayout));
  const [isBusy, setBusy] = useState(false);
  const isListed = (s: HomeSection) => isHomeRow(s.key) && !unavailable.includes(s.key);
  const shown = sections.filter(isListed);
  const kept = sections.filter((s) => !isListed(s));
  const update = (next: HomeSection[]) => setSections([...next, ...kept]);
  const save = async () => {
    const next = serializeHomeLayout(sections);
    let before: string | null = null;
    setBusy(true);
    const isSaved = await commit(
      (s) => {
        if (!s.profile) return s;
        before = s.profile.homeLayout;
        return { ...s, profile: { ...s.profile, homeLayout: next } };
      },
      "Hoje reorganizado.",
      {
        label: "Desfazer",
        onAction: () =>
          void commit(
            (s) => (s.profile && before !== null ? { ...s, profile: { ...s.profile, homeLayout: before } } : s),
            "Ordem anterior restaurada.",
          ),
      },
    );
    setBusy(false);
    if (isSaved) onClose();
  };
  return (
    <View style={styles.editor}>
      <AppText size={fontSize.sm} color={colors.muted}>
        A ordem da gaveta do Hoje.
      </AppText>
      <View>
        {shown.map((section, i) => (
          <SectionRow
            key={section.key}
            section={section}
            isFirst={i === 0}
            isLast={i === shown.length - 1}
            onToggle={() => update(toggleHomeSection(shown, section.key))}
            onMove={(delta) => update(moveHomeSection(shown, section.key, delta))}
          />
        ))}
      </View>
      <View style={styles.actions}>
        <Button label="Ordem padrão" variant="secondary" onPress={() => setSections(parseHomeLayout(""))} style={styles.action} />
        <Button label={isBusy ? "Salvando…" : "Salvar"} busy={isBusy} onPress={() => void save()} style={styles.action} />
      </View>
    </View>
  );
}

/**
 * "Editar Hoje" (HOJE-01): subir, descer e ocultar os combinados e os atalhos abaixo da mesa.
 * Salva em profile.homeLayout; "Desfazer" devolve a ordem anterior. O que não se aplica (medicação sem
 * caneta) ou já está na mesa (refeições e água) fica fora da lista, guardado no fim da ordem.
 */
export function HomeLayoutSheet({ visible, unavailable = [], onClose }: Partial<EditorProps> & { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} title="Editar Hoje" onClose={onClose}>
      {visible && <LayoutEditor unavailable={unavailable} onClose={onClose} />}
    </Sheet>
  );
}

/** Botão de texto no fim do Hoje que abre o "Editar Hoje". */
export function EditHomeButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Editar Hoje"
      onPress={onPress}
      style={({ pressed }) => [styles.open, pressed && styles.openPressed]}
    >
      <Phosphor name="slidersHorizontal" size={20} color={colors.text} />
      <AppText size={fontSize.md}>Editar Hoje</AppText>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  open: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 4 },
  openPressed: { opacity: 0.6 },
  editor: { gap: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  name: { flex: 1, minWidth: 0 },
  nameHidden: { textDecorationLine: "line-through" },
  moves: { flexDirection: "row", gap: 4 },
  actions: { flexDirection: "row", gap: 10 },
  action: { flex: 1 },
}));
