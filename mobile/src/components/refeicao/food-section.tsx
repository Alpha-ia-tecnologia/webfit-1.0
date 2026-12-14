import { History, Info } from "@/components/ui/icons";
import type { ReactNode, Ref } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { webAttrs } from "./web-a11y";

type TitleProps = {
  children: string;
  /** Relógio de "Seus frequentes". */
  withHistory?: boolean;
  /** Título do prato: com foco programático ("Ver prato"). */
  isPlate?: boolean;
  titleRef?: Ref<View>;
};

/** Título de seção (.food-section-title). */
export function SectionTitle({ children, withHistory = false, isPlate = false, titleRef }: TitleProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View
      ref={titleRef}
      style={styles.title}
      accessible
      accessibilityRole="header"
      accessibilityLabel={children}
      {...(isPlate ? webAttrs({ tabIndex: -1 }) : null)}
    >
      {withHistory ? <History size={18} color={colors.text} /> : null}
      <AppText heading size={fontSize.xl}>
        {children}
      </AppText>
    </View>
  );
}

type SectionProps = {
  title: string;
  withHistory?: boolean;
  /** Cabeçalho próprio (ex.: "Tabela TACO" com informação e contagem). */
  head?: ReactNode;
  children: ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** Seção com título e a lista de alimentos (.food-section + .food-list). */
export function FoodSection({ title, withHistory, head, children, onLayout }: SectionProps) {
  const styles = useStyles();
  return (
    <View style={styles.section} onLayout={onLayout}>
      {head ?? <SectionTitle withHistory={withHistory}>{title}</SectionTitle>}
      <View style={styles.list} role="list" aria-label={title}>
        {children}
      </View>
    </View>
  );
}

type TacoHeadProps = {
  /** "Tabela TACO" ou, com preparos da TBCA na lista, "Tabelas TACO e TBCA". */
  title: string;
  count: string;
  onInfo: () => void;
};

/** "Tabela TACO (i) · N resultados". */
export function TacoHead({ title, count, onInfo }: TacoHeadProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.head}>
      <SectionTitle>{title}</SectionTitle>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sobre as tabelas de alimentos e as medidas caseiras"
        {...webAttrs({ "aria-haspopup": "dialog" })}
        onPress={onInfo}
        style={styles.infoHit}
      >
        {({ pressed }) => (
          <View collapsable={false} style={[styles.info, pressed && styles.infoPressed]}>
            <Info size={18} color={colors.muted} />
          </View>
        )}
      </Pressable>
      <AppText size={fontSize.md} color={colors.muted} style={styles.count}>
        {count}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  section: { gap: 4 },
  list: { gap: 0 },
  title: { flexDirection: "row", alignItems: "center", gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  /** Toque de 44 px em volta do círculo de 32 (sem hitSlop, que o web ignora), sem mudar o layout. */
  infoHit: { width: 44, height: 44, margin: -6, alignItems: "center", justifyContent: "center" },
  info: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  infoPressed: { backgroundColor: colors.surface2 },
  count: { marginLeft: "auto" },
}));
