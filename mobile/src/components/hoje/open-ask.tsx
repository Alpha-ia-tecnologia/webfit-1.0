import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { askIsAllergy, askQuestion, askTold, confirmAsk, dropAsk, undoRecord } from "@shared/lib/chat-ask";
import { localDate, uid } from "@shared/lib/domain";
import { sectionIndexOf } from "@shared/lib/profile-summary";
import { bodyNumbers } from "@shared/lib/space";
import type { AppState, ChatAsk, ChatMessage } from "@shared/types";
import { SquareButton } from "@/components/agente/square-button";
import { AppText, EnterView } from "@/components/ui";
import { TablePill } from "@/components/ui/table-pill";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { Balloon } from "./balloon";

/**
 * A pergunta que ficou aberta na conversa, no lugar da fala do dia (OpenAsk do web): responder aqui vale o mesmo que
 * responder lá, e o registro fica com a hora em que a pessoa contou. O lápis abre a conversa para corrigir.
 */
export function OpenAsk({ message, ask }: { message: ChatMessage; ask: ChatAsk }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const router = useRouter();
  const { state, commit, notify } = useApp();
  const [isBusy, setBusy] = useState(false);
  const busy = useRef(false);
  const today = localDate();
  const { id } = message;
  const title = askQuestion(ask, today, bodyNumbers(state.profile!, today) === "hidden");

  const answer = async (change: (s: AppState) => AppState): Promise<ChatMessage | null> => {
    if (busy.current) return null;
    busy.current = true;
    setBusy(true);
    const done: { message: ChatMessage | null } = { message: null };
    await commit((s) => {
      const next = change(s);
      done.message = next === s ? null : (next.messages.find((m) => m.id === id) ?? null);
      return next;
    }, "");
    busy.current = false;
    setBusy(false);
    return done.message;
  };
  const confirm = async () => {
    const saved = await answer((s) => confirmAsk(s, id, { now: new Date(), uid }));
    if (!saved) return notify("Não foi possível anotar. Abra a conversa e confira.", "warning");
    const index = (saved.turn?.records?.length ?? 1) - 1;
    notify(saved.text, "success", {
      label: "Desfazer",
      onAction: () => void commit((s) => undoRecord(s, id, index, new Date()), "Registro desfeito."),
    });
  };
  const drop = async () => {
    if (await answer((s) => dropAsk(s, id))) notify("Certo, não anotei.", "info");
  };
  const tellAllergy = async () => {
    if (await answer((s) => askIsAllergy(s, id)))
      router.push({ pathname: "/anamnese", params: { secao: String(Math.max(0, sectionIndexOf("allergies"))) } });
  };

  return (
    <EnterView key={id} isReduced={isReduced}>
      <View testID="open-ask">
        <Balloon voice={{ key: `pergunta:${id}`, text: title }} />
        <AppText size={fontSize.md} color={colors.muted} style={styles.told}>
          {askTold(message, today)}
        </AppText>
        {ask.kind === "gosto" ? (
          <View style={styles.actions}>
            <TablePill label="É só gosto" isDisabled={isBusy} onPress={() => void confirm()} />
            <TablePill label="É alergia" isDisabled={isBusy} onPress={() => void tellAllergy()} />
          </View>
        ) : (
          <View style={styles.actions}>
            <TablePill label="Anotar" icon="check" isMain isDisabled={isBusy} onPress={() => void confirm()} />
            <SquareButton icon="pencilSimple" label="Corrigir na conversa" onPress={() => router.navigate("/agente")} />
            <SquareButton icon="x" label="Não é isso" isBusy={isBusy} onPress={() => void drop()} />
          </View>
        )}
      </View>
    </EnterView>
  );
}

const useStyles = makeStyles(() => ({
  told: { marginTop: 4 },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
}));
