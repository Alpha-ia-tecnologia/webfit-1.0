import { useState } from "react";
import { View } from "react-native";
import type { InsightChip, InsightSheetAction } from "@shared/lib/day";
import { mealWord } from "@shared/lib/diary-day";
import { Button } from "@/components/ui";
import { Balloon, type Voice } from "./balloon";
import { SaySheet } from "./say-line";

type Props = {
  /** O cumprimento com o primeiro passo do dia. */
  voice: Voice;
  onSpoken: () => void;
  mealCategory: string;
  /** Volume do toque único; null com restrição hídrica (abre o formulário de volume). */
  quickWaterMl: number | null;
  /** Recado do agente, alerta, sinais e ajuste da meta. */
  chips: InsightChip[];
  onMeal: () => void;
  onWater: () => void;
  onMood: () => void;
  onSheetAction: (action: InsightSheetAction) => void;
  onDismiss: (key: string) => void;
};

/**
 * A fala enquanto o dia está em branco (HOJE-X3, StartCard do web): o cumprimento e o primeiro passo, sem
 * cobrança. Tocar no balão abre três registros de um toque e os recados do dia, se houver.
 */
export function StartCard({ voice, onSpoken, mealCategory, quickWaterMl, chips, onMeal, onWater, onMood, onSheetAction, onDismiss }: Props) {
  const [isOpen, setOpen] = useState(false);
  return (
    <View testID="start-card">
      <Balloon voice={voice} onSpoken={onSpoken} onOpen={() => setOpen(true)} testID="start-title" />
      <SaySheet
        isOpen={isOpen}
        title="Comece seu dia"
        chips={chips}
        onSheetAction={onSheetAction}
        onDismiss={onDismiss}
        onClose={() => setOpen(false)}
        actions={(then) => (
          <>
            <Button label={`Registrar ${mealWord(mealCategory)}`} wide onPress={then(onMeal)} />
            <Button
              label={quickWaterMl ? `Registrar ${quickWaterMl} ml de água` : "Registrar água"}
              variant="secondary"
              wide
              onPress={then(onWater)}
            />
            <Button label="Registrar bem-estar" variant="secondary" wide onPress={then(onMood)} />
          </>
        )}
      />
    </View>
  );
}
