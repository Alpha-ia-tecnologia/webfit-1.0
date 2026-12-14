import Slider from "@react-native-community/slider";
import { ChevronDown, ShieldCheck } from "@/components/ui/icons";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { SYRINGES, fmtMl, fmtNumber2, syringeProfile, volumeMl } from "@shared/lib/injection";
import type { SyringeUnits } from "@shared/types";
import { AppText, Card, LiveAnnouncement } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";
import { SyringeFigure, SyringeLens } from "./syringe-figure";
import { useWebAriaDisabled } from "./use-web-aria-disabled";

/** Seringas da menor para a maior no seletor. */
const ORDERED = [...SYRINGES].sort((a, b) => a.units - b.units);
const LENS_SYRINGE: SyringeUnits = 100;

type Props = {
  syringe: SyringeUnits;
  onSyringe: (next: SyringeUnits) => void;
  /** UI a aspirar; null sem dose ou quando a dose não cabe em 100 UI. */
  units: number | null;
  /** A dose informada não cabe em 100 UI (o herói mostra "—" sem pedir a dose de novo). */
  isOverflow: boolean;
  /** Anúncio para o leitor de tela (atalho, dose digitada, ±0,05 mg, seringa, concentração). */
  announcement: string;
  /** Ajuste manual: controle deslizante e botões de 1 e 5 UI. */
  onUnits: (units: number) => void;
  /** Toque em ±1/±5 UI enquanto a dose não cabe: o aviso do estouro (a dose prescrita não é trocada). */
  onBlocked: () => void;
};

type FineProps = {
  label: string;
  accessibilityLabel: string;
  /** Sem efeito algum (ex.: "Diminuir" sem dose). */
  disabled: boolean;
  /** Parece desativado (aria-disabled), mas o toque responde com `onBlocked`. */
  isBlocked: boolean;
  onPress: () => void;
  onBlocked: () => void;
};

function FineButton({ label, accessibilityLabel, disabled, isBlocked, onPress, onBlocked }: FineProps) {
  const styles = useStyles();
  const button = useRef<View>(null);
  useWebAriaDisabled(button, isBlocked);
  const isInactive = disabled || isBlocked;
  return (
    <Pressable
      ref={button}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isInactive }}
      disabled={disabled}
      onPress={isBlocked ? onBlocked : onPress}
      style={({ pressed }) => [styles.fine, pressed && !isInactive && styles.pressed, isInactive && styles.disabled]}
    >
      <AppText size={fontSize.md}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * Seringa (SERINGA-03): tipo em rádios, "Aspire até" em destaque, a figura calibrada com a lupa na de
 * 100 UI, a dica fixa "Antes de medir" e o ajuste manual recolhido.
 */
export function SyringeCard({ syringe, onSyringe, units, isOverflow, announcement, onUnits, onBlocked }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isManualOpen, setManualOpen] = useState(false);
  const profile = syringeProfile(syringe);
  const isEmpty = units === null;
  const step = (delta: number) => {
    if (units === null) {
      if (delta > 0) onUnits(Math.min(delta, syringe));
      return;
    }
    onUnits(Math.min(syringe, Math.max(1, units + delta)));
  };
  // Com estouro, ±1/±5 UI trocariam a dose prescrita por 1–5 UI sem aviso: ficam bloqueados e avisam.
  const fine = (label: string, accessibilityLabel: string, delta: number) => (
    <FineButton
      label={label}
      accessibilityLabel={accessibilityLabel}
      disabled={isEmpty && !isOverflow && delta < 0}
      isBlocked={isOverflow}
      onPress={() => step(delta)}
      onBlocked={onBlocked}
    />
  );
  return (
    <Card style={styles.card}>
      <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
        Seringa
      </AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de seringa" style={styles.segmented}>
        {ORDERED.map((s) => {
          const isOn = s.units === syringe;
          return (
            <Pressable
              key={s.units}
              accessibilityRole="radio"
              accessibilityLabel={`Seringa de ${s.title}`}
              accessibilityState={{ checked: isOn }}
              aria-checked={isOn}
              onPress={() => onSyringe(s.units)}
              style={({ pressed }) => [styles.segment, isOn && styles.segmentOn, pressed && !isOn && styles.segmentPressed]}
            >
              <AppText size={fontSize.md} color={isOn ? colors.text : colors.muted}>
                {s.title}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.hero} testID="injection-hero">
        <View style={styles.heroRow}>
          <AppText size={fontSize.md} color={colors.muted}>
            Aspire até
          </AppText>
          <AppText heading size={fontSize["7xl"]} lineHeight={fontSize["7xl"]} style={styles.tabular}>
            {isEmpty ? "—" : `${units} UI`}
          </AppText>
          <AppText size={fontSize.lg}>
            <AppText size={fontSize.lg} testID="injection-volume" style={styles.tabular}>
              {isEmpty ? "—" : fmtNumber2(volumeMl(units))}
            </AppText>{" "}
            ml
          </AppText>
        </View>
        {isEmpty && !isOverflow && (
          <AppText size={fontSize.base} color={colors.muted}>
            Informe a dose prescrita para ver quanto aspirar.
          </AppText>
        )}
      </View>
      <LiveAnnouncement message={announcement} />

      <View style={styles.viewport}>
        <SyringeFigure profile={profile} units={units} />
        {syringe === LENS_SYRINGE && units !== null && <SyringeLens profile={profile} units={units} />}
        <AppText color={colors.muted} align="center">
          Leia na borda do êmbolo · imagem ilustrativa
        </AppText>
      </View>

      <View style={styles.tip}>
        <ShieldCheck size={18} color={colors.text} />
        <View style={styles.grow}>
          <AppText size={fontSize.md} accessibilityRole="header">
            Antes de medir
          </AppText>
          <AppText size={fontSize.md} color={colors.muted}>
            Confira o tipo da seringa antes de ler as unidades: 100 UI equivalem a 1 ml.
          </AppText>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isManualOpen }}
        aria-expanded={isManualOpen}
        onPress={() => setManualOpen(!isManualOpen)}
        style={({ pressed }) => [styles.manualToggle, pressed && styles.segmentPressed]}
      >
        <AppText size={fontSize.lg} style={styles.grow}>
          Ajuste manual
        </AppText>
        <View style={isManualOpen && styles.chevronOpen}>
          <ChevronDown size={16} color={colors.text} />
        </View>
      </Pressable>
      {isManualOpen && (
        <View style={styles.manual}>
          <Slider
            accessibilityLabel="Unidades na seringa"
            accessibilityValue={{
              min: 1,
              max: syringe,
              now: units ?? undefined,
              text: units === null ? "Sem dose" : `${units} UI, ${fmtMl(volumeMl(units))}`,
            }}
            disabled={isEmpty}
            minimumValue={1}
            maximumValue={syringe}
            step={1}
            value={units ?? 1}
            onValueChange={(value) => onUnits(Math.min(syringe, Math.max(1, Math.round(value))))}
            minimumTrackTintColor={colors.text}
            maximumTrackTintColor={colors.surface2}
            thumbTintColor={colors.text}
            style={styles.slider}
          />
          <View style={styles.fineRow}>
            {fine("−5 UI", "Diminuir 5 UI", -5)}
            {fine("−1", "Diminuir 1 UI", -1)}
            {fine("+1", "Aumentar 1 UI", 1)}
            {fine("+5 UI", "Aumentar 5 UI", 5)}
          </View>
        </View>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  grow: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ["tabular-nums"] },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.4 },
  card: { gap: 14, paddingVertical: 18 },
  segmented: { flexDirection: "row", gap: 4 },
  segment: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  segmentOn: { backgroundColor: colors.surface2 },
  segmentPressed: { opacity: 0.7 },
  hero: { alignItems: "center", gap: 2 },
  heroRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", flexWrap: "wrap", columnGap: 12 },
  viewport: { gap: 8 },
  tip: { flexDirection: "row", gap: 10 },
  manualToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingRight: 4,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  manual: { gap: 12 },
  slider: { width: "100%", height: 44 },
  fineRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  fine: {
    minHeight: 44,
    minWidth: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
  },
}));
