import { usePathname, useRouter } from "expo-router";
import { ArrowLeft, Bell, ChevronLeft } from "@/components/ui/icons";
import { useEffect, useState, type ReactNode, type Ref } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { localDate } from "@shared/lib/domain";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, IconButton } from "@/components/ui";
import { fmtShortDate } from "@shared/lib/format";
import { initialsOf } from "@/lib/format";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * Espelho do HeaderPortal/useHeaderOptions do web (FOUNDATION-API §1): a tela passa as peças direto ao cabeçalho.
 * `actions` = botões da tela à direita, antes do sino (use `IconButton variant="header"`); `hideBell` tira o sino.
 */
/** Rotas em que o cabeçalho não tem sino, como no App do web: Diário (busca e calendário) e Seringa (o guia (i)). */
const NO_BELL_ROUTES: ReadonlySet<string> = new Set(["/diario", "/injecao"]);

type Slots = {
  actions?: ReactNode;
  hideBell?: boolean;
  /** Rolagem do conteúdo: transparente no topo (fundo da página) e em vidro depois de rolar. */
  scrollY?: SharedValue<number>;
};

type Props =
  | {
      variant: "home";
      /** O fio do dia, ao lado do avatar. */
      lead: ReactNode;
      /** Água e proteína, à direita. */
      rings: ReactNode;
      scrollY?: SharedValue<number>;
    }
  | (Slots & {
      /** Abas da barra inferior: título grande à esquerda, sem voltar. */
      variant: "large";
      title: string;
      /** Linha curta ACIMA do título (Diário: "Quinta, 24 de setembro"). */
      kicker?: string;
      /** No lugar do título (o avatar do Meu agente): o título fica só para o leitor de tela. */
      lead?: ReactNode;
      extra?: ReactNode;
      /** Nome antigo de `actions` (o calendário do Diário): o mesmo lugar, antes do sino. */
      action?: ReactNode;
    })
  | (Slots & {
      variant: "default";
      title: string;
      subtitle?: string;
      /** Rota de volta; sem valor, usa o histórico. */
      backTo?: string;
      /** Voltar dentro da própria tela (as partes do Meu espaço), com o nome do lugar para onde volta. */
      back?: { label: string; onPress: () => void; ref?: Ref<View> };
      /** Linha extra abaixo do título (ex.: faixa de datas do Diário). */
      extra?: ReactNode;
      /** Slot "center" do web: troca o título VISÍVEL (a pílula do Registro); o título segue como cabeçalho oculto. */
      center?: ReactNode;
      /** "start" = título grande à esquerda (Despensa); padrão, título centrado de 17 px. */
      align?: "center" | "start";
      /** false = sem sino (nome antigo de `hideBell`). */
      showBell?: boolean;
    });

/**
 * Cabeçalho das telas (FOUNDATION-API §1.3): Hoje (avatar, fio do dia e anéis), abas (título grande)
 * ou telas empilhadas (voltar + título ou o slot central). O fundo é o da página; o fio embaixo aparece depois de
 * rolar (quando a tela passa `scrollY`). No Hoje quem cumprimenta é a
 * fala logo abaixo, o sino mora na gaveta, e a data e o "Olá" seguem para o leitor de tela.
 */
export function AppHeader(props: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { state, unread } = useApp();
  const isHome = props.variant === "home";
  const bell = (
    <IconButton
      icon={Bell}
      variant="header"
      accessibilityLabel={`Notificações${unread ? `, ${unread} não lidas` : ""}`}
      badge={unread > 0}
      onPress={() => router.push("/notificacoes")}
    />
  );
  const hideBell =
    props.variant !== "home" &&
    (props.hideBell === true || (props.variant === "default" && props.showBell === false) || NO_BELL_ROUTES.has(pathname));
  const actions = props.variant === "large" ? (props.actions ?? props.action) : props.variant === "default" ? props.actions : null;
  return (
    <View style={[styles.header, isHome && styles.headerHome, { paddingTop: insets.top + 8 }]}>
      <ScrollGlass scrollY={props.scrollY} />
      {props.variant === "home" ? (
        <View style={[styles.row, styles.rowHome]}>
          <View style={styles.user}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Meu perfil"
              onPress={() => router.push("/espaco")}
              style={({ pressed }) => [styles.avatarHit, pressed && styles.pressed]}
            >
              <View style={styles.avatarTable}>
                <AppText size={fontSize.sm} lineHeight={18}>
                  {initialsOf(state.profile?.name ?? "")}
                </AppText>
              </View>
            </Pressable>
            <View>
              <AppText style={srOnly}>{fmtShortDate(localDate())}</AppText>
              <AppText style={srOnly} accessibilityRole="header">
                Olá, {state.profile?.name.trim().split(/\s+/)[0] ?? ""}.
              </AppText>
            </View>
            <View style={styles.copy}>{props.lead}</View>
          </View>
          {props.rings}
        </View>
      ) : props.variant === "large" ? (
        <>
          <View style={[styles.row, styles.rowTable]}>
            <View style={styles.leadRow}>
              {props.lead ? (
                <>
                  {props.lead}
                  <AppText accessibilityRole="header" style={srOnly}>
                    {props.title}
                  </AppText>
                </>
              ) : (
                <LargeTitle title={props.title} kicker={props.kicker} scrollY={props.scrollY} />
              )}
            </View>
            {actions}
            {hideBell ? null : bell}
          </View>
          {props.extra ? <View style={styles.extra}>{props.extra}</View> : null}
        </>
      ) : (
        <>
          <View style={[styles.row, props.back && styles.rowBack]}>
            {/* Com a pílula no centro (Registrar refeição, conceito 02): voltar redondo, com a seta "←". */}
            <IconButton
              ref={props.back?.ref}
              icon={props.center || props.back ? ArrowLeft : ChevronLeft}
              variant={props.center ? "headerRound" : "header"}
              accessibilityLabel={props.back?.label ?? "Voltar"}
              onPress={() => {
                if (props.back) props.back.onPress();
                else if (props.backTo) router.replace(props.backTo as never);
                else if (router.canGoBack()) router.back();
                else router.replace("/");
              }}
            />
            <StackedTitle title={props.title} subtitle={props.subtitle} center={props.center} align={props.align ?? "center"} />
            {actions}
            {hideBell ? (actions || props.align === "start" ? null : <View style={styles.spacer} />) : bell}
          </View>
          {props.extra ? <View style={styles.extra}>{props.extra}</View> : null}
        </>
      )}
    </View>
  );
}

/** Rolagem (px) até o fundo do cabeçalho aparecer por inteiro. */
const GLASS_DISTANCE = 12;

/** Fundo da página com o fio embaixo, só depois de rolar; sem `scrollY`, nunca aparece. */
function ScrollGlass({ scrollY }: { scrollY?: SharedValue<number> }) {
  const styles = useStyles();
  const glassMotion = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, (scrollY?.value ?? 0) / GLASS_DISTANCE)),
  }));
  return <Animated.View pointerEvents="none" style={[styles.glass, glassMotion]} testID="header-glass" />;
}

type StackedTitleProps = { title: string; subtitle?: string; center?: ReactNode; align: "center" | "start" };

/** Título das telas empilhadas: centrado (17 px), à esquerda (24 px, Despensa, como o web) ou oculto atrás do slot central. */
function StackedTitle({ title, subtitle, center, align }: StackedTitleProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isStart = align === "start";
  const heading = (
    <AppText
      heading
      size={isStart ? fontSize["2xl"] : fontSize.lg}
      numberOfLines={1}
      align={isStart ? "left" : "center"}
      accessibilityRole="header"
      lineHeight={isStart ? 30 : 22}
      style={center ? srOnly : undefined}
    >
      {title}
    </AppText>
  );
  if (center)
    return (
      <View style={styles.centerSlot}>
        {heading}
        {center}
      </View>
    );
  return (
    <View style={styles.titleBlock}>
      {heading}
      {subtitle ? (
        <AppText size={fontSize["2xs"]} color={colors.muted} numberOfLines={1} align={isStart ? "left" : "center"} lineHeight={16}>
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}

/** Título grande das abas (28 px) e o tamanho compacto a que ele chega ao rolar (17 px). */
const LARGE_SIZE = fontSize["3xl"];
const LARGE_LINE = 32;
const COMPACT_SCALE = fontSize.lg / LARGE_SIZE;
/** Rolagem (px) que leva do título grande ao compacto: a altura da linha do título. */
const COLLAPSE_DISTANCE = LARGE_LINE;

/** 0 = título grande, 1 = compacto; com movimento reduzido, troca de uma vez na metade do caminho. */
function collapseProgress(y: number, isReduced: boolean): number {
  "worklet";
  if (isReduced) return y > COLLAPSE_DISTANCE / 2 ? 1 : 0;
  return Math.min(1, Math.max(0, y / COLLAPSE_DISTANCE));
}

/** Preferência "reduzir movimento" do sistema, acompanhando mudanças com o app aberto. */
function useReduceMotion(): boolean {
  const [isReduced, setReduced] = useState(false);
  useEffect(() => {
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (isMounted) setReduced(value);
      })
      // Sem resposta do sistema, o título segue a rolagem (comportamento padrão).
      .catch(() => {
        if (isMounted) setReduced(false);
      });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      isMounted = false;
      subscription?.remove();
    };
  }, []);
  return isReduced;
}

/**
 * Título das abas: encolhe de 28 para 17 px, escalando a partir da esquerda conforme a rolagem. É sempre o mesmo texto e o único título da tela; nada é duplicado para o leitor de tela. A data de outro dia
 * (Diário) fica ao lado do título e encolhe com ele; em tela estreita, desce para a linha de baixo.
 */
function LargeTitle({ title, kicker, scrollY }: { title: string; kicker?: string; scrollY?: SharedValue<number> }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReduceMotion();
  const titleMotion = useAnimatedStyle(() => {
    const progress = collapseProgress(scrollY?.value ?? 0, isReduced);
    return { transform: [{ scale: 1 - progress * (1 - COMPACT_SCALE) }] };
  });
  return (
    <View style={styles.largeBlock}>
      <Animated.View style={[styles.titleOrigin, styles.titleTable, titleMotion]} testID="large-title">
        <AppText size={LARGE_SIZE} numberOfLines={1} accessibilityRole="header" lineHeight={LARGE_LINE}>
          {title}
        </AppText>
        {kicker ? (
          <AppText size={fontSize.md} color={colors.muted} numberOfLines={1} style={styles.titleDate}>
            {kicker}
          </AppText>
        ) : null}
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 6,
    zIndex: 40,
  },
  headerHome: { paddingBottom: 12 },
  /** Fundo do cabeçalho depois de rolar, atrás do conteúdo. */
  glass: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  user: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 },
  /** 36 px de avatar num alvo de 44; os botões ficam rentes à borda da página. */
  avatarHit: { width: 44, height: 44, padding: 4, marginLeft: -4 },
  avatarTable: { flex: 1, borderRadius: 18, backgroundColor: colors.avatar, alignItems: "center", justifyContent: "center" },
  rowTable: { gap: 4, marginRight: -8 },
  rowHome: { gap: 8 },
  /** A seta rente à margem da página e o sino no lugar de sempre. */
  rowBack: { gap: 4, marginLeft: -10, marginRight: -8 },
  copy: { flex: 1, minWidth: 0 },
  leadRow: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  largeBlock: { flex: 1, minWidth: 0 },
  /** O título encolhe preso à margem esquerda, centrado na linha. */
  titleOrigin: { transformOrigin: "left center" },
  titleTable: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 12 },
  titleDate: { maxWidth: "100%" },
  titleBlock: { flex: 1, minWidth: 0, gap: 1 },
  centerSlot: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center" },
  spacer: { width: 44 },
  extra: { paddingTop: 2 },
  pressed: { transform: [{ scale: 0.95 }] },
}));
