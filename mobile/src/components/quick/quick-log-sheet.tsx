import { usePathname } from "expo-router";
import { Camera, Droplets, Heart, Images, Scale, Syringe, Utensils, type AppIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { mealSummary } from "@shared/lib/diary-day";
import { localDate } from "@shared/lib/domain";
import { mealArt, slotArt } from "@shared/lib/food-art";
import { dishesFrom, recentMeals, type Dish } from "@shared/lib/meals";
import { COPY } from "@shared/lib/copy";
import { AppText, Button, Sheet } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { selectionHaptic } from "@/lib/haptics";
import { MEAL_PHOTO_MAX_BYTES, pickPhoto } from "@/lib/storage";
import { useApp } from "@/state/app-context";
import type { QuickView } from "@/state/app-context-types";
import { useDiaryActions } from "@/state/use-diary-actions";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { QuickEntryForm } from "./quick-entry-form";
import { WeightForm } from "./weight-form";

type Mode = "grid" | "foto" | QuickView;
/** `ink`: comida em tomate e água em azul; o resto fica na cor do texto. */
type Tile = { key: string; label: string; icon: AppIcon; ink?: "food" | "water"; run: () => void };

/** Pratos na lista "Repetir" (1 toque + Desfazer). */
const REPEAT_LIMIT = 3;
const COLUMNS = 3;
const TITLES: Record<Mode, string> = {
  grid: COPY.quickLog,
  agua: "Registrar água",
  bem_estar: "Registrar bem-estar",
  peso: "Peso",
  foto: "Foto do prato",
};

function TileButton({ tile }: { tile: Tile }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const Icon = tile.icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tile.label}
      onPress={() => {
        selectionHaptic();
        tile.run();
      }}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Icon size={28} color={tile.ink === "food" ? colors.tomato : tile.ink === "water" ? colors.waterDeep : colors.text} />
      <AppText size={fontSize.md} align="center" numberOfLines={2} lineHeight={fontSize.md * 1.25}>
        {tile.label}
      </AppText>
    </Pressable>
  );
}

/** Um prato para repetir: o desenho do alimento, o nome, o que tem nele e de quando é. */
function RepeatRow({ dish, onPress }: { dish: Dish; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Repetir agora: ${dish.title}, ${dish.when ? `de ${dish.when}` : "favorito"}`}
      onPress={onPress}
      style={({ pressed }) => [styles.repeat, pressed && styles.pressed]}
    >
      <FoodArt art={mealArt([dish], 1)[0] ?? slotArt(dish.title)} />
      <View style={styles.repeatText}>
        <AppText size={fontSize.lg} numberOfLines={1}>
          {dish.title}
        </AppText>
        <AppText size={fontSize.base} color={colors.muted} numberOfLines={1}>
          {mealSummary({ items: dish.items, description: "" }).text}
        </AppText>
      </View>
      <AppText size={fontSize.base} color={colors.muted}>
        {dish.when ?? "favorito"}
      </AppText>
    </Pressable>
  );
}

/**
 * Registro rápido (HOJE-02): folha com a grade 3×2 (Refeição, Foto do prato, Água, Bem-estar, Peso e,
 * para quem usa caneta, Aplicação) e a lista "Repetir" com 3 pratos recentes. Aberto no Diário,
 * registra no dia aberto; em qualquer outra tela, hoje; pelo "+" da Evolução, já no formulário do assunto e no dia
 * escolhido no gráfico. A foto só é anexada à refeição nova (não estima calorias).
 */
export function QuickLogSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, date, setDate, editMeal, openInjection, notify, quickRequest } = useApp();
  const actions = useDiaryActions();
  const pathname = usePathname();
  const [mode, setMode] = useState<Mode>("grid");
  const today = localDate();
  const logDate = quickRequest?.day ?? (pathname === "/diario" ? date : today);
  // Refeição, água e bem-estar leem o dia do contexto: alinha antes de abrir o formulário.
  const alignDate = () => {
    if (date !== logDate) setDate(logDate);
  };
  // Abre na grade ou no formulário pedido; fechada por qualquer caminho (abrir a refeição, navegar), volta à grade.
  const [wasVisible, setWasVisible] = useState(false);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    setMode((visible && quickRequest?.view) || "grid");
  }
  const close = () => {
    setMode("grid");
    onClose();
  };
  const p = state.profile;
  const usesPen = p?.weightLossPen === "sim" || state.injections.length > 0;
  const dishes = dishesFrom(state.savedMeals, recentMeals(state.diary), today).slice(0, REPEAT_LIMIT);
  const tiles: Tile[] = [
    {
      key: "refeicao",
      label: "Refeição",
      icon: Utensils,
      ink: "food",
      run: () => {
        alignDate();
        editMeal(null);
      },
    },
    { key: "foto", label: "Foto do prato", icon: Camera, ink: "food", run: () => setMode("foto") },
    {
      key: "agua",
      label: "Água",
      icon: Droplets,
      ink: "water",
      run: () => {
        alignDate();
        setMode("agua");
      },
    },
    {
      key: "bem_estar",
      label: "Bem-estar",
      icon: Heart,
      run: () => {
        alignDate();
        setMode("bem_estar");
      },
    },
    { key: "peso", label: "Peso", icon: Scale, run: () => setMode("peso") },
    ...(usesPen
      ? [
          {
            key: "aplicacao",
            label: "Aplicação",
                  icon: Syringe,
            run: () => openInjection(null),
          },
        ]
      : []),
  ];
  const rows = Array.from({ length: Math.ceil(tiles.length / COLUMNS) }, (_, i) =>
    tiles.slice(i * COLUMNS, i * COLUMNS + COLUMNS),
  );
  /** A foto passa pelas mesmas regras do anexo da tela de refeição (redução e limite de tamanho). */
  const attachDishPhoto = async (source: "camera" | "library") => {
    try {
      const picked = await pickPhoto(source, MEAL_PHOTO_MAX_BYTES);
      if (!picked) return;
      alignDate();
      editMeal(null, { photo: picked.dataUrl });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível anexar a foto.", "warning");
    }
  };
  const repeat = async (dish: Dish) => {
    if (await actions.repeatMeal(dish.items)) close();
  };

  return (
    <Sheet visible={visible} title={TITLES[mode]} look={mode === "agua" ? "manha" : undefined} isBare={mode === "agua"} onClose={close}>
      {mode === "agua" || mode === "bem_estar" ? (
        <QuickEntryForm type={mode} onDone={close} />
      ) : mode === "peso" ? (
        <WeightForm day={logDate} onDone={close} />
      ) : mode === "foto" ? (
        <View style={styles.sources}>
          <AppText size={fontSize.base} color={colors.muted}>
            A foto fica junto da refeição nova; os alimentos você escolhe na busca.
          </AppText>
          <View style={styles.sourceRow}>
            <Button label="Câmera" variant="secondary" icon={Camera} onPress={() => void attachDishPhoto("camera")} style={styles.source} />
            <Button label="Galeria" variant="secondary" icon={Images} onPress={() => void attachDishPhoto("library")} style={styles.source} />
          </View>
        </View>
      ) : (
        <>
          <View style={styles.grid}>
            {rows.map((row, index) => (
              <View key={index} style={styles.row}>
                {row.map((tile) => (
                  <TileButton key={tile.key} tile={tile} />
                ))}
                {Array.from({ length: COLUMNS - row.length }, (_, i) => (
                  <View key={`vazio-${i}`} style={styles.spacer} />
                ))}
              </View>
            ))}
          </View>
          {dishes.length > 0 && (
            <View style={styles.repeatSection}>
              <AppText size={fontSize.md} color={colors.muted} accessibilityRole="header" style={styles.repeatTitle}>
                Repetir
              </AppText>
              {dishes.map((dish) => (
                <RepeatRow key={dish.id} dish={dish} onPress={() => void repeat(dish)} />
              ))}
            </View>
          )}
        </>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { gap: 4 },
  row: { flexDirection: "row", gap: 4 },
  spacer: { flex: 1 },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 92,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 16,
  },

  pressed: { backgroundColor: colors.wash },
  repeatSection: { gap: 0 },
  repeat: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },

  sources: { gap: 12 },
  sourceRow: { flexDirection: "row", gap: 12 },
  source: { flex: 1 },
  repeatText: { flex: 1, minWidth: 0 },
  repeatTitle: { marginBottom: 6 },
}));
