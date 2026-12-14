import {
  Camera,
  Images,
  Keyboard,
  ReceiptText,
  Refrigerator,
  Sparkles,
  type AppIcon,
} from "@/components/ui/icons";
import { useEffect } from "react";
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, Notice } from "@/components/ui";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";
import { AreaAlert, AreaStatus } from "./area-status";
import { ToggleRow } from "./toggle-row";
import { BUSY_TEXT, LOCATION_OPTIONS, type PantryBusy, type PantryLocation, type PhotoMode } from "./types";

/** Abaixo desta largura (@media 359px do web), "Digitar" desce para uma linha só dele. */
const NARROW = 360;
/** Altura da prévia da foto. */
const PHOTO_HEIGHT = 240;
/** Linha do "escaneando": desce e sobe em 1,6 s; com movimento reduzido, só um véu parado. */
const SCAN_MS = 1600;
const SCAN_LINE = 4;
const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

const MODES: { key: PhotoMode; icon: AppIcon; title: string; sub: string }[] = [
  { key: "pantry_photo", icon: Refrigerator, title: "Geladeira ou despensa", sub: "foto dos alimentos" },
  { key: "shopping_photo", icon: ReceiptText, title: "Nota de compras", sub: "lista de compras realizadas" },
];

type Props = {
  consentAi: boolean;
  aiReady: boolean;
  canAi: boolean;
  busy: PantryBusy;
  /** Erro desta área, já mascarado. */
  error: string | null;
  photoMode: PhotoMode;
  onPhotoMode: (mode: PhotoMode) => void;
  location: PantryLocation;
  onLocation: (location: PantryLocation) => void;
  photo: string;
  onAttach: (kind: "camera" | "library") => void;
  onScan: () => void;
  onCancel: () => void;
  onManual: () => void;
  onOpenEspaco: () => void;
};

/**
 * Adicionar alimentos (AGENTE-10), dentro da folha de mesmo nome: o que está na foto, "Digitar",
 * câmera/galeria e reconhecimento.
 */
export function AddPantry(props: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { busy, canAi, photo } = props;
  const isBusy = !!busy;
  const status = busy === "photo" || busy === "scan" ? busy : null;
  return (
    <View style={styles.root}>
      <AppText size={fontSize.base} color={colors.muted}>
        Fotografe ou digite. Você revisa tudo antes de salvar.
      </AppText>
      <Notices {...props} />
      <ToggleRow
        label="Local inicial dos itens"
        caption="Local inicial dos itens"
        options={LOCATION_OPTIONS}
        value={props.location}
        onChange={props.onLocation}
        disabled={isBusy}
      />
      <CaptureTiles {...props} />
      <View style={styles.actions}>
        <Button label="Tirar foto" icon={Camera} variant="secondary" disabled={isBusy} onPress={() => props.onAttach("camera")} style={styles.action} />
        <Button label="Galeria" icon={Images} variant="secondary" disabled={isBusy} onPress={() => props.onAttach("library")} style={styles.action} />
      </View>
      {!!photo && (
        <View style={styles.scan}>
          <Image source={{ uri: photo }} style={styles.photo} resizeMode="contain" accessibilityLabel="Foto selecionada" />
          {busy === "scan" && <ScanLine />}
        </View>
      )}
      {status && <AreaStatus text={BUSY_TEXT[status]} onCancel={status === "scan" ? props.onCancel : undefined} />}
      <Button label="Reconhecer itens da foto" icon={Sparkles} disabled={!photo || !canAi} onPress={props.onScan} />
    </View>
  );
}

function Notices({ consentAi, aiReady, error, onOpenEspaco }: Props) {
  return (
    <>
      {!consentAi ? (
        <>
          <Notice>O cadastro manual funciona sem IA. Autorize o agente para reconhecer fotos e criar receitas.</Notice>
          <Button label="Abrir Meu espaço" variant="text" onPress={onOpenEspaco} />
        </>
      ) : (
        !aiReady && <Notice>O agente está desconectado. Você pode cadastrar os alimentos manualmente.</Notice>
      )}
      {error ? <AreaAlert text={error} /> : null}
    </>
  );
}

/** "O que está na foto?" (rádios) e o bloco "Digitar", na mesma linha. */
function CaptureTiles({ busy, photoMode, onPhotoMode, onManual }: Props) {
  const styles = useStyles();
  const isNarrow = useWindowDimensions().width < NARROW;
  const isBusy = !!busy;
  return (
    <View style={styles.field}>
      <AppText size={fontSize.md}>
        O que está na foto?
      </AppText>
      <View style={[styles.tiles, isNarrow && styles.tilesNarrow]}>
        <View role="radiogroup" accessibilityLabel="O que está na foto?" style={[styles.radios, !isNarrow && styles.radiosWide]}>
          {MODES.map((mode) => {
            const isOn = photoMode === mode.key;
            return (
              <Pressable
                key={mode.key}
                role="radio"
                accessibilityLabel={`${mode.title}, ${mode.sub}`}
                accessibilityState={{ checked: isOn, disabled: isBusy }}
                {...webAttrs({ "aria-checked": isOn })}
                disabled={isBusy}
                onPress={() => {
                  if (isOn) return;
                  selectionHaptic();
                  onPhotoMode(mode.key);
                }}
                style={({ pressed }) => [styles.tile, styles.tileFlex, isOn && styles.tileOn, pressed && styles.pressed, isBusy && styles.disabled]}
              >
                <TileBody icon={mode.icon} title={mode.title} sub={mode.sub} isOn={isOn} />
              </Pressable>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Digitar: cadastrar item manualmente"
          accessibilityState={{ disabled: isBusy }}
          disabled={isBusy}
          onPress={onManual}
          style={({ pressed }) => [styles.tile, isNarrow ? styles.typeNarrow : styles.tileFlex, pressed && styles.pressed, isBusy && styles.disabled]}
        >
          <TileBody icon={Keyboard} title="Digitar" sub="cadastrar item manualmente" />
        </Pressable>
      </View>
    </View>
  );
}

function TileBody({ icon: Icon, title, sub, isOn = false }: { icon: AppIcon; title: string; sub: string; isOn?: boolean }) {
  const colors = useThemeColors();
  return (
    <>
      <Icon size={24} color={isOn ? colors.white : colors.text} />
      <View>
        <AppText heading size={fontSize.md} lineHeight={fontSize.md * 1.3} color={isOn ? colors.white : colors.text}>
          {title}
        </AppText>
        <AppText size={fontSize.sm} lineHeight={fontSize.sm * 1.35} color={isOn ? colors.onFillSoft : colors.muted}>
          {sub}
        </AppText>
      </View>
    </>
  );
}

/** Linha que percorre a foto enquanto o agente reconhece os itens (decorativa). */
function ScanLine() {
  const styles = useStyles();
  const isReduced = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    if (isReduced) {
      cancelAnimation(progress);
      progress.value = 0;
      return;
    }
    progress.value = withRepeat(withTiming(1, { duration: SCAN_MS }), -1, true);
    return () => cancelAnimation(progress);
  }, [isReduced, progress]);
  const moving = useAnimatedStyle(() => ({
    transform: [{ translateY: progress.value * (PHOTO_HEIGHT - SCAN_LINE) }],
  }));
  if (isReduced) return <View {...HIDDEN} testID="pantry-scan-overlay" style={[StyleSheet.absoluteFill, styles.veil]} />;
  return <Animated.View {...HIDDEN} testID="pantry-scan-overlay" style={[styles.line, moving]} />;
}

const useStyles = makeStyles((colors) => ({
  root: { gap: 12 },
  field: { gap: 7 },
  tiles: { flexDirection: "row", gap: 8 },
  tilesNarrow: { flexDirection: "column" },
  radios: { flexDirection: "row", gap: 8 },
  radiosWide: { flex: 2 },
  tileFlex: { flex: 1 },
  tile: {
    minWidth: 0,
    minHeight: 96,
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surface2,
    justifyContent: "space-between",
  },
  typeNarrow: { minHeight: 0 },
  tileOn: { backgroundColor: colors.fill },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { flexGrow: 1 },
  scan: { height: PHOTO_HEIGHT, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.surface2 },
  photo: { width: "100%", height: PHOTO_HEIGHT },
  line: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: SCAN_LINE,
    backgroundColor: colors.text,
  },
  veil: { backgroundColor: colors.border, opacity: 0.35 },
}));
