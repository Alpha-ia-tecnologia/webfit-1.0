import { LinearGradient } from "expo-linear-gradient";
import { Minus, Plus } from "@/components/ui/icons";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import {
  formatValue,
  nudgeRuler,
  offsetFromValue,
  PX_PER_TICK,
  readTyped,
  RULER_EMPTY_HELPER,
  rulerTicks,
  toNumber,
  valueFromOffset,
  type RulerConfig,
  type RulerTick,
} from "@shared/components/anamnese/inputs";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, horizontal } from "@/theme/tokens";
import { QBlock, QHelp, QLabel } from "./q-block";

type Props = {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  value: string | number | null;
  config: RulerConfig;
  /** Texto auxiliar sob o valor (ex.: IMC estimado). */
  helper?: string;
  onChange: (value: string) => void;
};

// Medidas de .ruler / .tick em AnamneseInputs.css.
const TRACK_HEIGHT = 84;
const TRACK_PADDING_BOTTOM = 10;
const TICK_HEIGHT = { major: 28, mid: 20, minor: 14 } as const;
const LABEL_WIDTH = 48;
const LABEL_GAP = 6;
const FADE_WIDTH = "22%";
const SYNC_MS = 150;
const SYNC_ANIMATED_MS = 400;
/** Sem rolagem nova por este tempo, o valor sob o marcador é gravado mesmo sem evento de fim de arrasto. */
const IDLE_MS = 160;
const FINE_BUTTON_SIZE = 44;
/** Largura de cada caractere do número em digitação (44 px, dígitos tabulares). */
const DIGIT_WIDTH = 27;
const NUMBER_MAX_LENGTH = 7;
const isWeb = Platform.OS === "web";

/** Leva o foco (teclado no web, leitor de tela no aparelho) ao controle que acabou de aparecer. */
function focusNode(node: View | null) {
  if (!node) return;
  if (isWeb) (node as unknown as { focus?: () => void }).focus?.();
  else AccessibilityInfo.sendAccessibilityEvent(node, "focus");
}

/**
 * Régua horizontal rolável com marcador central e −/+ ao lado do número, igual à do app web.
 * Opcional sem valor fica recolhida numa linha com "Informar".
 * Durante o arrasto só o número exibido muda (estado local); o valor sobe para a tela
 * quando a rolagem para. Reenviar cada evento de rolagem à anamnese inteira deixava o
 * número segundos atrasado no aparelho. A entrega não depende só dos eventos de fim de
 * arrasto, que nem sempre chegam: a pausa da rolagem e a saída da tela também gravam.
 * Tocar no número abre a digitação ("172,5"); texto incompleto conta como sem resposta.
 */
export function Ruler({ label, hint, error, optional, value, config, helper, onChange }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const numeric = toNumber(value);
  const current = numeric ?? config.initial;
  const [isOpen, setOpen] = useState(false);
  const isCollapsed = !!optional && numeric === null && !isOpen;
  const scroller = useRef<ScrollView>(null);
  const slider = useRef<View>(null);
  const addButton = useRef<View>(null);
  const pendingFocus = useRef<"slider" | "add" | null>(null);
  // Valor que veio do próprio arrasto: evita reposicionar a régua sob o dedo do usuário.
  const fromScroll = useRef<number | null>(null);
  // Rolagens programáticas também disparam onScroll; até este instante elas são ignoradas.
  const syncUntil = useRef(0);
  // Onde a última rolagem programática parou: um evento atrasado dali não é escolha da pessoa.
  const syncTarget = useRef(0);
  // Só a rolagem começada pela pessoa vira valor; no web não há evento de início de arrasto.
  const isArmed = useRef(isWeb);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ numeric, onChange });
  latest.current = { numeric, onChange };
  // Valor exibido enquanto o dedo está na régua; null quando o valor da tela prevalece.
  const [live, setLive] = useState<number | null>(null);
  const liveRef = useRef<number | null>(null);
  // Texto em digitação; null quando o número gravado prevalece.
  const [typed, setTyped] = useState<string | null>(null);
  const [typedError, setTypedError] = useState<string | null>(null);
  const beforeTyping = useRef<number | null>(null);
  const isTyping = typed !== null;
  // Largura visível da trilha, medida no aparelho: o recuo lateral é metade dela para que
  // o traço sob o marcador central represente o valor (padding: 0 50% no web).
  const [viewport, setViewport] = useState(0);
  const ticks = useMemo(() => rulerTicks(config), [config]);
  const pad = viewport / 2;
  // Rótulos inteiros quando o espaçamento entre traços maiores é inteiro (ex.: 0,2 × 5 = 1).
  const labelDecimals = Number((config.tickStep * config.majorEvery).toFixed(6)) % 1 ? 1 : 0;

  const scrollToValue = (target: number, animated: boolean) => {
    syncUntil.current = Date.now() + (animated ? SYNC_ANIMATED_MS : SYNC_MS);
    // O ajuste fino após o arrasto (animado) ainda faz parte do gesto da pessoa.
    if (!animated) isArmed.current = isWeb;
    syncTarget.current = offsetFromValue(target, config);
    scroller.current?.scrollTo({ x: syncTarget.current, animated });
  };
  const showLive = (next: number | null) => {
    liveRef.current = next;
    setLive(next);
  };

  // Valor vindo da tela (botões, preenchimento externo) prevalece e reposiciona a régua.
  useEffect(() => {
    if (!viewport || isCollapsed) return;
    showLive(null);
    if (fromScroll.current === current) return;
    // Entre uma tecla e outra ("1", "17", "172") a régua espera onde está.
    if (isTyping && numeric === null) return;
    scrollToValue(current, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, config, viewport, isCollapsed, isTyping]);
  // Sair da tela com a régua ainda em movimento grava o número que estava à vista.
  useEffect(
    () => () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      const pending = liveRef.current;
      if (pending !== null && pending !== latest.current.numeric) latest.current.onChange(String(pending));
    },
    [],
  );
  // Ao abrir ou recolher pela ação da pessoa, o foco segue para o controle que apareceu.
  useEffect(() => {
    const target = pendingFocus.current === "slider" ? slider.current : pendingFocus.current === "add" ? addButton.current : null;
    pendingFocus.current = null;
    focusNode(target);
  }, [isCollapsed]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width === viewport) return;
    fromScroll.current = null;
    setViewport(width);
  };
  const handleContentSizeChange = () => {
    if (viewport && fromScroll.current === null) scrollToValue(current, false);
  };
  const stopTyping = () => {
    setTyped(null);
    setTypedError(null);
  };
  /** Esquece a rolagem em curso: o valor que chega agora vem de outro controle. */
  const dropScroll = () => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    fromScroll.current = null;
    showLive(null);
  };
  const nudge = (delta: number) => {
    const from = live ?? current;
    dropScroll();
    stopTyping();
    onChange(String(nudgeRuler(from, delta, config)));
  };
  const startTyping = () => {
    const shownNow = live ?? numeric;
    dropScroll();
    if (shownNow !== numeric) onChange(String(shownNow));
    beforeTyping.current = shownNow;
    // Um opcional que ficou vazio no meio da digitação não pode recolher sob o cursor.
    setOpen(true);
    setTypedError(null);
    setTyped("");
  };
  const type = (text: string) => {
    dropScroll();
    setTypedError(null);
    setTyped(text);
    // Campo apagado: volta a valer o número de antes, que segue à vista em cinza.
    const next = text.trim() ? readTyped(text, config).value : beforeTyping.current;
    onChange(next === null ? "" : String(next));
  };
  const endTyping = () => {
    if (typed === null) return;
    const { message } = readTyped(typed, config);
    if (message) setTypedError(message);
    else stopTyping();
  };
  const clear = () => {
    dropScroll();
    stopTyping();
    pendingFocus.current = optional ? "add" : null;
    setOpen(false);
    onChange("");
  };
  const deliver = (next: number) => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (next === latest.current.numeric) return;
    fromScroll.current = next;
    latest.current.onChange(String(next));
  };
  const handleBeginDrag = () => {
    isArmed.current = true;
    syncUntil.current = 0;
    stopTyping();
  };
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!viewport || !isArmed.current || Date.now() < syncUntil.current) return;
    const x = event.nativeEvent.contentOffset.x;
    if (liveRef.current === null && Math.abs(x - syncTarget.current) < 1) return;
    const next = valueFromOffset(x, config);
    if (next !== liveRef.current) showLive(next);
    if (typed !== null) stopTyping();
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      deliver(next);
      // No aparelho quem encaixa no traço é o snapToInterval; o navegador não tem esse encaixe.
      if (isWeb) scrollToValue(next, false);
    }, IDLE_MS);
  };
  // Ao soltar: grava já, porque a pessoa pode tocar em Continuar com a régua ainda deslizando.
  const handleRelease = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (viewport && isArmed.current) deliver(valueFromOffset(event.nativeEvent.contentOffset.x, config));
  };
  // Ao terminar a inércia: garante o traço sob o marcador e entrega o valor à tela.
  const handleSettle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!viewport || !isArmed.current) return;
    const x = event.nativeEvent.contentOffset.x;
    const next = valueFromOffset(x, config);
    if (Math.abs(x - offsetFromValue(next, config)) > 0.5) scrollToValue(next, true);
    deliver(next);
  };

  if (isCollapsed)
    return (
      <View style={styles.collapsed}>
        <View style={styles.collapsedLabel}>
          <QLabel label={label} optional isCollapsed />
        </View>
        <Pressable
          ref={addButton}
          accessibilityRole="button"
          accessibilityLabel={`Informar ${label}`}
          onPress={() => {
            pendingFocus.current = "slider";
            setOpen(true);
          }}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        >
          <Plus size={16} color={colors.text} />
          <AppText size={fontSize.md}>
            Informar
          </AppText>
        </Pressable>
        {hint || error ? (
          <View style={styles.collapsedHelp}>
            <QHelp hint={hint} error={error} />
          </View>
        ) : null}
      </View>
    );

  const shownValue = live ?? numeric;
  const isEmpty = shownValue === null;
  const shown = isEmpty ? "—" : formatValue(shownValue, config.decimals);
  // Na digitação, o número de antes fica em cinza até a primeira tecla.
  const ghost = isTyping && beforeTyping.current !== null ? formatValue(beforeTyping.current, config.decimals) : "—";
  const problem = typedError ?? error;
  const fine = formatValue(config.fineStep, config.fineStep % 1 ? 1 : 0);
  return (
    <QBlock
      label={label}
      optional={optional}
      hint={hint}
      error={problem}
      right={
        config.allowNone ? (
          <Pressable accessibilityRole="button" onPress={clear} style={styles.noneHit}>
            {({ pressed }) => (
              <View style={[styles.none, pressed && styles.pressed]}>
                <AppText size={fontSize.sm} color={colors.muted}>
                  Não informar
                </AppText>
              </View>
            )}
          </Pressable>
        ) : undefined
      }
    >
      <View style={styles.card}>
        <View style={styles.valueRow}>
          <FineButton icon={Minus} label={`Diminuir ${fine} ${config.unit}`} onPress={() => nudge(-config.fineStep)} />
          {isTyping ? (
            <View style={[styles.value, styles.valueTyping]}>
              <TextInput
                autoFocus
                value={typed}
                onChangeText={type}
                onBlur={endTyping}
                inputMode="decimal"
                keyboardType="decimal-pad"
                returnKeyType="done"
                maxLength={NUMBER_MAX_LENGTH}
                placeholder={ghost}
                placeholderTextColor={colors.muted}
                accessibilityLabel={`Digitar ${label}`}
                style={[styles.number, { width: Math.max(2, (typed || ghost).length) * DIGIT_WIDTH + 8 }, typedError ? styles.numberInvalid : null]}
              />
              <AppText heading size={fontSize.xl} importantForAccessibility="no" style={styles.unitTyping}>
                {config.unit}
              </AppText>
            </View>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={`Digitar ${label}`} accessibilityHint={isEmpty ? "Sem resposta" : `${shown} ${config.unit}`} onPress={startTyping} style={styles.value}>
              <View style={styles.numberRest}>
                <AppText heading size={fontSize["6xl"]} lineHeight={44} color={isEmpty ? colors.muted : colors.text}>
                  {shown}
                </AppText>
              </View>
              <AppText heading size={fontSize.xl}>
                {config.unit}
              </AppText>
            </Pressable>
          )}
          <FineButton icon={Plus} label={`Aumentar ${fine} ${config.unit}`} onPress={() => nudge(config.fineStep)} />
        </View>
        {helper || isEmpty ? (
          <AppText size={fontSize.sm} color={colors.muted} align="center" style={styles.helper}>
            {helper || RULER_EMPTY_HELPER}
          </AppText>
        ) : null}
        <View
          ref={slider}
          style={styles.track}
          accessible
          focusable
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: Math.min(config.min, current), max: Math.max(config.max, current), now: numeric ?? undefined, text: isEmpty ? "não informado" : `${shown} ${config.unit}` }}
          // O react-native-web não gera aria-valuetext a partir do accessibilityValue: o leitor de tela do web lia o controle sem valor.
          aria-valuemin={Math.min(config.min, current)}
          aria-valuemax={Math.max(config.max, current)}
          aria-valuenow={numeric ?? undefined}
          aria-valuetext={isEmpty ? "não informado" : `${shown} ${config.unit}`}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => nudge(event.nativeEvent.actionName === "increment" ? config.fineStep : -config.fineStep)}
        >
          <ScrollView
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            scrollEventThrottle={16}
            decelerationRate="fast"
            // Cada parada é um valor que pode ser gravado (meio centímetro, 100 g), não só os traços.
            snapToInterval={(PX_PER_TICK * config.step) / config.tickStep}
            snapToAlignment="start"
            onLayout={handleLayout}
            onContentSizeChange={handleContentSizeChange}
            onScrollBeginDrag={handleBeginDrag}
            onScroll={handleScroll}
            onScrollEndDrag={handleRelease}
            onMomentumScrollEnd={handleSettle}
            contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: TRACK_PADDING_BOTTOM, alignItems: "flex-end", height: TRACK_HEIGHT - 2 }}
          >
            {/* O rótulo sob o ponteiro some: o número grande já mostra o valor (usa o valor gravado,
                não o do arrasto, para a trilha não ser redesenhada a cada quadro). */}
            <Track ticks={ticks} labelDecimals={labelDecimals} hidden={current} />
          </ScrollView>
          {/* Equivalente ao mask-image do web: as pontas da régua somem no fundo do cartão. */}
          <LinearGradient pointerEvents="none" colors={[colors.bg, colors.wheelFade]} start={horizontal.start} end={horizontal.end} style={[styles.fade, styles.fadeLeft]} />
          <LinearGradient pointerEvents="none" colors={[colors.wheelFade, colors.bg]} start={horizontal.start} end={horizontal.end} style={[styles.fade, styles.fadeRight]} />
          <View pointerEvents="none" style={styles.marker}>
            <View style={styles.markerDot} />
          </View>
        </View>
      </View>
    </QBlock>
  );
}

/** Trilha estática (memo): só é redesenhada quando o valor gravado muda, nunca durante o arrasto. */
const Track = memo(function Track({ ticks, labelDecimals, hidden }: { ticks: RulerTick[]; labelDecimals: number; hidden: number }) {
  return (
    <>
      {ticks.map((tick) => (
        <Tick key={tick.value} tick={tick} labelDecimals={labelDecimals} showLabel={tick.major && tick.value !== hidden} />
      ))}
    </>
  );
});

/** Um traço; memo para que mudar o rótulo oculto redesenhe só os dois traços afetados. */
const Tick = memo(function Tick({ tick, labelDecimals, showLabel }: { tick: RulerTick; labelDecimals: number; showLabel: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const kind = tick.major ? "major" : tick.mid ? "mid" : "minor";
  return (
    <View style={[styles.tick, { height: TICK_HEIGHT[kind] }]}>
      <View style={[styles.tickLine, kind === "major" && styles.tickLineMajor]} />
      {showLabel && (
        <AppText size={fontSize.xs} color={colors.muted} align="center" style={styles.tickLabel}>
          {formatValue(tick.value, labelDecimals)}
        </AppText>
      )}
    </View>
  );
});

/** −/+ só com ícone, redondos, ao lado do número (o nome acessível diz o passo: "Aumentar 0,5 kg"). */
function FineButton({ icon: Icon, label, onPress }: { icon: typeof Minus; label: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.fineButton, pressed && styles.finePressed]}>
      <Icon size={18} color={colors.text} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  // .q-none
  // Toque de 44 px em volta da pílula (sem hitSlop, que o web ignora), sem mudar o layout.
  noneHit: { minHeight: 44, marginVertical: -8, justifyContent: "center" },
  none: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.surface2 },
  // .q-collapsed: uma linha de ~56 px com "Informar" no lugar da régua
  collapsed: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 12, rowGap: 8, minHeight: 56, paddingVertical: 8 },
  collapsedLabel: { flex: 1, minWidth: 0 },
  collapsedHelp: { flexBasis: "100%" },
  // .q-add
  add: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.surface2 },
  pressed: { transform: [{ scale: 0.96 }] },
  // .ruler-card
  card: {},
  // .ruler-value-row
  valueRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  value: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 6, flexShrink: 1, minWidth: 0 },
  // O campo do Android não informa a linha de base: a unidade desceria para o pé dele.
  valueTyping: { alignItems: "flex-end" },
  unitTyping: { marginBottom: 2 },
  // O traço sob o número diz que ele aceita digitação.
  numberRest: { borderBottomWidth: 1, borderColor: colors.border, paddingHorizontal: 2 },
  number: {
    height: 46,
    paddingVertical: 0,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderColor: colors.text,
    color: colors.text,
    textAlign: "center",
    fontFamily: fontFamily(),
    fontSize: fontSize["6xl"],
    fontVariant: ["tabular-nums"],
  },
  numberInvalid: { borderColor: colors.rose400 },
  helper: { marginTop: 4 },
  // .fine-btn
  fineButton: { width: FINE_BUTTON_SIZE, height: FINE_BUTTON_SIZE, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  finePressed: { transform: [{ scale: 0.92 }], backgroundColor: colors.wash },
  // .ruler
  track: { height: TRACK_HEIGHT, marginTop: 12, overflow: "hidden" },
  fade: { position: "absolute", top: 0, bottom: 0, width: FADE_WIDTH },
  fadeLeft: { left: 0 },
  fadeRight: { right: 0 },
  // .ruler-marker e o ponto no topo
  marker: { position: "absolute", top: 6, bottom: 8, left: "50%", width: 2, marginLeft: -1, borderRadius: 999, backgroundColor: colors.tomato },
  markerDot: { position: "absolute", top: -3, left: "50%", width: 10, height: 10, marginLeft: -5, borderRadius: 5, backgroundColor: colors.tomato },
  // .tick: slot de 12 px com o traço encostado à esquerda; o valor do traço fica sob o marcador em x = 0 do slot.
  tick: { width: PX_PER_TICK, justifyContent: "flex-end" },
  tickLine: { position: "absolute", left: 0, bottom: 0, width: 2, height: "100%", borderRadius: 999, backgroundColor: colors.border },
  tickLineMajor: { backgroundColor: colors.inkOff },
  tickLabel: { position: "absolute", left: 1 - LABEL_WIDTH / 2, bottom: TICK_HEIGHT.major + LABEL_GAP, width: LABEL_WIDTH },
}));
