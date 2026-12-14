import { Camera, Images, Mic, ScanText, Sparkles, type AppIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import type { PlatePhoto } from "@shared/lib/plate-photo";
import type { FoodItem } from "@shared/types";
import { AppText, Button, Card, Notice, Sheet } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { PhotoDraft } from "./photo-draft";
import { webAttrs } from "./web-a11y";

/** Nome acessível do atalho da foto (na tela, só "Foto") e título da folha de escolha. */
const PHOTO_TITLE = "Foto do prato";
/** Atalho de ditado: "Voz" na tela; o nome acessível começa com "Descrever" (a folha é a mesma). */
const VOICE_LABEL = "Descrever por voz";

type TilesProps = {
  hasPhoto: boolean;
  aiAvailable: boolean;
  onPhoto: (source: "camera" | "library") => void;
  onLabel: () => void;
  /** "Voz" (DIARIO-07): abre a folha "Descrever refeição", com o ditado do aparelho. */
  onDescribe: () => void;
};

/** Um atalho: o desenho e uma palavra; o nome acessível diz o que o toque faz. */
function Tile({ icon: Icon, title, label, onPress }: { icon: AppIcon; title: string; label: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...webAttrs({ "aria-haspopup": "dialog" })}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Icon size={26} color={colors.text} />
      <AppText size={fontSize.md} align="center">
        {title}
      </AppText>
    </Pressable>
  );
}

/**
 * Atalhos acima da busca, numa linha de três desenhos (CaptureTiles do web): foto do prato (anexada ao registro;
 * o agente separa os itens quando está disponível), voz (a folha do texto, com o ditado no aparelho) e
 * rótulo (cadastrar um alimento com os valores da embalagem). Sem código de barras: não há base de códigos na TACO.
 */
export function CaptureTiles({ hasPhoto, aiAvailable, onPhoto, onLabel, onDescribe }: TilesProps) {
  const styles = useStyles();
  const [isChoosing, setChoosing] = useState(false);
  // O que o toque faz agora: só no nome acessível.
  const sub = hasPhoto ? "toque para trocar a foto" : aiAvailable ? "a IA separa os itens" : "fica junto do registro";
  const choose = (source: "camera" | "library") => {
    setChoosing(false);
    onPhoto(source);
  };
  return (
    <View style={styles.tiles}>
      <Tile icon={Camera} title={hasPhoto ? "Trocar foto" : "Foto"} label={`${PHOTO_TITLE}, ${sub}`} onPress={() => setChoosing(true)} />
      <Tile icon={Mic} title="Voz" label={VOICE_LABEL} onPress={onDescribe} />
      <Tile icon={ScanText} title="Rótulo" label="Rótulo, novo alimento" onPress={onLabel} />
      <Sheet visible={isChoosing} title={PHOTO_TITLE} onClose={() => setChoosing(false)}>
        <View style={styles.sources}>
          <Button label="Câmera" variant="secondary" icon={Camera} onPress={() => choose("camera")} style={styles.source} />
          <Button label="Galeria" variant="secondary" icon={Images} onPress={() => choose("library")} style={styles.source} />
        </View>
      </Sheet>
    </View>
  );
}

type PhotoProps = {
  photo: string;
  analysis: string;
  /** Itens estruturados da análise (já mascarados); sem eles, o texto de sempre. */
  draft: PlatePhoto | null;
  /** Muda a cada análise: o rascunho recomeça com as escolhas padrão. */
  draftKey: number;
  allergyDetails: string;
  canAnalyze: boolean;
  analyzing: boolean;
  aiBlocked: boolean;
  onAnalyze: () => void;
  onRemove: () => void;
  onAddFoods: (foods: FoodItem[]) => void;
  onSearch: (name: string) => void;
};

/** Foto anexada: miniatura, remover e pedir a análise ao agente (itens para conferir ou texto). */
export function PhotoCard({
  photo,
  analysis,
  draft,
  draftKey,
  allergyDetails,
  canAnalyze,
  analyzing,
  aiBlocked,
  onAnalyze,
  onRemove,
  onAddFoods,
  onSearch,
}: PhotoProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Card accessibilityLabel="Foto anexada">
      <View style={styles.photoRow}>
        <Image source={{ uri: photo }} style={styles.thumb} accessibilityLabel="Foto da refeição a registrar" />
        <View style={styles.photoActions}>
          <Button
            label={analyzing ? "Analisando…" : "Pedir análise ao agente"}
            variant="secondary"
            size="sm"
            icon={Sparkles}
            disabled={!canAnalyze}
            busy={analyzing}
            onPress={() => !analyzing && onAnalyze()}
          />
          <Button label="Remover foto" variant="text" onPress={onRemove} />
        </View>
      </View>
      {aiBlocked && (
        <AppText size={fontSize.base} color={colors.muted}>
          A análise requer conexão com o agente e sua autorização em Meu espaço.
        </AppText>
      )}
      {draft ? (
        <PhotoDraft
          key={draftKey}
          draft={draft}
          allergyDetails={allergyDetails}
          onAddFoods={onAddFoods}
          onSearch={onSearch}
        />
      ) : analysis ? (
        <Notice>
          <AppText size={fontSize.md}>
            {analysis}
          </AppText>
          <AppText size={fontSize.base} color={colors.muted}>
            Confira os alimentos e busque cada um abaixo antes de salvar.
          </AppText>
        </Notice>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  tiles: { flexDirection: "row", gap: 8 },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 84,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: colors.surface2,
  },
  pressed: { backgroundColor: colors.wash },
  sources: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  source: { flexGrow: 1 },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  thumb: { width: 88, height: 88, borderRadius: 14 },
  photoActions: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 6 },
}));
