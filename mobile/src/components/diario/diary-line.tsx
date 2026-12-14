import { useEffect, useState, type ReactNode, type Ref } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { PhosphorName } from "@shared/design/phosphor";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { LineCopy, LineHit, LineName, LineSub, LineTime, TableLine } from "@/components/ui/table-line";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";

/** Espaço entre as ações: acompanha a tela, para as quatro caberem numa linha a 360 px. */
const ACTION_GAP = { min: 10, max: 20, ofWidth: 0.036 };
const OPEN_MS = 200;

export type LineAction = {
  label: string;
  icon: PhosphorName;
  onSelect: () => void;
  /** Nome completo para o leitor de tela quando o rótulo é curto demais sozinho. */
  spoken?: string;
};

/** O que fazer com o registro, à vista quando a linha está aberta (no lugar do menu "⋯"). */
function LineActions({ actions }: { actions: LineAction[] }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const gap = Math.min(ACTION_GAP.max, Math.max(ACTION_GAP.min, useWindowDimensions().width * ACTION_GAP.ofWidth));
  return (
    <View style={[styles.actions, { columnGap: gap }]}>
      {actions.map(({ label, icon, onSelect, spoken }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={spoken ?? label}
          onPress={onSelect}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Phosphor name={icon} size={20} color={colors.text} />
          <AppText size={fontSize.md}>{label}</AppText>
        </Pressable>
      ))}
    </View>
  );
}

/** Fatos da linha aberta, lado a lado: o horário, a proteína. */
export function LineFacts({ facts }: { facts: string[] }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.facts}>
      {facts.map((fact) => (
        <AppText key={fact} size={fontSize.md} color={colors.muted}>
          {fact}
        </AppText>
      ))}
    </View>
  );
}

type Props = {
  /** Nome da linha inteira para o leitor de tela ("Almoço, 12:20, arroz e feijão, 590 kcal"). */
  spoken: string;
  /** Texto, ou um desenho no lugar dele (os copos da água). */
  name: ReactNode;
  sub?: ReactNode;
  /** O mesmo apoio por extenso, no lugar do curto quando a linha está aberta. */
  fullSub?: ReactNode;
  /** Desenho antes do nome. */
  lead?: ReactNode;
  /** Desenhos, números e horário depois do nome. */
  end?: ReactNode;
  /** Botão ao lado, fora do toque da linha (o "+"). */
  aside?: ReactNode;
  /** Pergunta que fica à vista com a linha fechada ("Como ficou?"). */
  below?: ReactNode;
  /** O que a linha aberta mostra; sem ele e sem ações, `onSelect` responde ao toque. */
  details?: ReactNode;
  actions?: LineAction[];
  onSelect?: () => void;
  isHeading?: boolean;
  /** Registro dentro de uma refeição com mais de um: entra um pouco e perde um degrau. */
  isInner?: boolean;
  isHighlighted?: boolean;
  /** Recebe a linha destacada por um resultado da busca (para rolar até ela). */
  highlightRef?: Ref<View>;
  /** Abre sozinha quando a busca trouxe a pessoa até um registro de dentro dela. */
  opensFor?: boolean;
  testID?: string;
};

/**
 * Uma linha do Diário (DiaryLine do web): nome, desenhos e número. Tocar abre o resto no lugar (horário, proteína e o
 * que dá para fazer), sem menu escondido.
 */
export function DiaryLine({
  spoken,
  name,
  sub,
  fullSub = sub,
  lead,
  end,
  aside,
  below,
  details,
  actions = [],
  onSelect,
  isHeading = false,
  isInner = false,
  isHighlighted = false,
  highlightRef,
  opensFor = false,
  testID,
}: Props) {
  const styles = useStyles();
  const [isOpen, setOpen] = useState(false);
  useEffect(() => {
    if (opensFor) setOpen(true);
  }, [opensFor]);
  const text = isOpen ? fullSub : sub;
  return (
    <TableLine ref={isHighlighted ? highlightRef : undefined} style={[isInner && styles.inner, isHighlighted && styles.highlight]} testID={testID}>
      <View style={styles.row}>
        <LineHit
          label={spoken}
          isHeading={isHeading}
          isShared
          expanded={onSelect ? undefined : isOpen}
          onPress={onSelect ?? (() => setOpen(!isOpen))}
        >
          {lead}
          <LineCopy>
            {typeof name === "string" ? <LineName isInner={isInner}>{name}</LineName> : name}
            {typeof text === "string" ? <LineSub isFull={isOpen}>{text}</LineSub> : text}
          </LineCopy>
          {end}
        </LineHit>
        {aside}
      </View>
      {below}
      {!onSelect && isOpen ? (
        <Animated.View entering={FadeIn.duration(OPEN_MS)} style={styles.panel}>
          {details}
          {actions.length > 0 && <LineActions actions={actions} />}
        </Animated.View>
      ) : null}
    </TableLine>
  );
}

/** Algo do dia ainda sem registro (OpenLine do web): apagado, com o "+" no fim. A linha inteira é o botão. */
export function OpenLine({
  name,
  time,
  lead,
  spoken,
  onPress,
}: {
  name: string;
  time?: string;
  lead?: ReactNode;
  spoken?: string;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <TableLine>
      <LineHit label={spoken ?? name} onPress={onPress}>
        {lead}
        <LineName isOpen>{name}</LineName>
        {time ? <LineTime>{time}</LineTime> : null}
        <Phosphor name="plus" color={colors.text} />
      </LineHit>
    </TableLine>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center" },
  inner: { marginLeft: 16 },
  highlight: { backgroundColor: mixColors(colors.sun, colors.bg, 0.4) },
  panel: { paddingBottom: 12 },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 2, paddingBottom: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap" },
  action: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minWidth: 44, minHeight: 44, borderRadius: 10 },
  pressed: { backgroundColor: colors.wash },
}));
