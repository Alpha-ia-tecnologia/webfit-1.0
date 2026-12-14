import { Linking, View } from "react-native";
import { TACO_TOTAL, TACO_URL, TBCA_TOTAL, TBCA_URL } from "@shared/lib/food-catalog";
import { fmtNumber, plural } from "@shared/lib/format";
import { AppText, Button, Sheet } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

type MergeProps = {
  /** Nome do prato a carregar; sem prato, a folha fica fechada. */
  title: string | null;
  count: number;
  /** Com foto anexada, avisa que ela fica (carregar um prato nunca tira a foto). */
  hasPhoto: boolean;
  onMerge: () => void;
  onReplace: () => void;
  onClose: () => void;
};

/** "Juntar ou substituir?": carregar um prato quando o prato atual já tem itens. */
export function MergeSheet({ title, count, hasPhoto, onMerge, onReplace, onClose }: MergeProps) {
  const styles = useStyles();
  return (
    <Sheet visible={title !== null} title="Juntar ou substituir?" onClose={onClose}>
      <AppText size={fontSize.md}>
        {`Seu prato já tem ${plural(count, "item", "itens")}. Quer juntar “${title}” ao que já está no prato ou substituir os itens?`}
        {hasPhoto ? " A foto anexada continua." : ""}
      </AppText>
      <View style={styles.actions}>
        <Button label="Juntar aos itens" onPress={onMerge} />
        <Button label="Substituir itens" variant="secondary" onPress={onReplace} />
      </View>
    </Sheet>
  );
}

function SourceLink({ url, children }: { url: string; children: string }) {
  const styles = useStyles();
  return (
    <AppText
      size={fontSize.md}
      accessibilityRole="link"
      // Sem navegador no aparelho: nada a fazer (o nome da fonte continua na folha), sem rejeição solta.
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      style={styles.link}
    >
      {children}
    </AppText>
  );
}

/** "De onde vêm os valores": a TACO, a TBCA e o caráter aproximado das medidas caseiras. */
export function TacoInfoSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useThemeColors();
  return (
    <Sheet visible={visible} title="De onde vêm os valores" onClose={onClose}>
      <AppText size={fontSize.md}>
        {fmtNumber(TACO_TOTAL)} alimentos da{" "}
        <SourceLink url={TACO_URL}>TACO · NEPA/UNICAMP, 4ª edição (2011)</SourceLink> e{" "}
        {fmtNumber(TBCA_TOTAL)} alimentos do dia a dia que ela não tem, da{" "}
        <SourceLink url={TBCA_URL}>TBCA · USP/FoRC</SourceLink>, com a composição por 100 g.
      </AppText>
      <AppText size={fontSize.base} color={colors.muted}>
        As medidas caseiras (colher, concha, unidade) são aproximadas. Quando puder, confira na
        balança e ajuste os gramas.
      </AppText>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  link: { textDecorationLine: "underline" },
}));
