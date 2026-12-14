import { useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import { BackHandler, View } from "react-native";
import { SETTINGS_TAB } from "@shared/lib/copy";
import { localDate } from "@shared/lib/domain";
import { DocumentsTab } from "@/components/espaco/documents-tab";
import { GoalRing } from "@/components/espaco/goal-ring";
import { PersonRow } from "@/components/espaco/person-row";
import { ProfileAttention } from "@/components/espaco/profile-hub";
import { SettingsTab } from "@/components/espaco/settings-tab";
import { SpaceFacts } from "@/components/espaco/space-facts";
import { SpaceTools, type DocumentsTool } from "@/components/espaco/space-tools";
import { useGoalDraft } from "@/components/espaco/use-goal-draft";
import { WaterGoal } from "@/components/espaco/water-goal";
import { Screen } from "@/components/layout/screen";
import { IconButton } from "@/components/ui";
import { Download, SlidersHorizontal } from "@/components/ui/icons";
import { isEspacoLinkTab, type EspacoLinkTab } from "@/lib/espaco-link";
import { focusNode } from "@/lib/focus";
import { exportBackup, useLastBackup } from "@/lib/last-backup";
import { useTimeouts } from "@/lib/timeouts";
import { useApp } from "@/state/app-context";

const TITLE = "Meu espaço";
/** As partes que abrem por cima da frente da tela, com o próprio título no cabeçalho. */
const PART_TITLE: Record<EspacoLinkTab, string> = {
  documentos: "Exames e consultas",
  preferencias: SETTINGS_TAB.ariaLabel,
};
/** Espera a outra parte montar antes de levar o foco a ela. */
const FOCUS_MS = 120;
type Opener = DocumentsTool | "ajustes";

/** A frente: a pessoa, as metas que se puxam, o que o app sabe dela em ícones e os atalhos. */
function SpaceFace({ onDocuments, toolRef }: { onDocuments: (from: DocumentsTool) => void; toolRef: (key: string) => Ref<View> }) {
  const { draft, change, save } = useGoalDraft();
  const onSave = () => void save();
  return (
    <View testID="space-face">
      <PersonRow />
      <ProfileAttention />
      <GoalRing draft={draft} onChange={change} onSave={onSave} />
      <WaterGoal draft={draft} onChange={change} onSave={onSave} />
      <SpaceFacts />
      <SpaceTools onDocuments={onDocuments} toolRef={toolRef} />
    </View>
  );
}

/**
 * Meu espaço (ScreenEspaco do web): a frente ao toque; exames e ajustes abrem por cima, com voltar no cabeçalho. O
 * voltar do Android e o toque na aba Espaço também devolvem a frente.
 */
export function EspacoScreen() {
  const { state, notify } = useApp();
  const navigation = useNavigation();
  const { tab: requestedPart, pedido } = useLocalSearchParams<{ tab?: string; pedido?: string }>();
  // Atalhos de outras telas abrem uma parte. `pedido` muda a cada atalho (espacoHref): o mesmo ?tab de antes abre de
  // novo, mesmo que a pessoa já tenha voltado à frente com a tela montada.
  const [part, setPart] = useState<EspacoLinkTab | null>(isEspacoLinkTab(requestedPart) ? requestedPart : null);
  const back = useRef<View>(null);
  const tools = useRef<Record<string, View | null>>({});
  const opener = useRef<Opener | null>(null);
  const later = useTimeouts();
  const lastBackup = useLastBackup();
  useEffect(() => {
    if (isEspacoLinkTab(requestedPart)) setPart(requestedPart);
    else if (requestedPart === "perfil") setPart(null);
  }, [requestedPart, pedido]);
  const open = (next: EspacoLinkTab, from: Opener) => {
    opener.current = from;
    setPart(next);
    later(() => focusNode(back.current), FOCUS_MS);
  };
  const close = useCallback(() => {
    const key = opener.current;
    opener.current = null;
    setPart(null);
    if (key) later(() => focusNode(tools.current[key] ?? null), FOCUS_MS);
  }, [later]);
  useEffect(() => {
    const showFace = () => setPart(null);
    const onTab = navigation.addListener("tabPress" as never, showFace);
    // Trocar de aba deixa a frente pronta para a volta; a anamnese, aberta por cima, não mexe na parte aberta.
    const onBlur = navigation.addListener("blur" as never, () => {
      const tabs = navigation.getState();
      if (tabs && tabs.routes[tabs.index]?.name !== "espaco") showFace();
    });
    return () => {
      onTab();
      onBlur();
    };
  }, [navigation]);
  useFocusEffect(
    useCallback(() => {
      if (!part) return undefined;
      const press = BackHandler.addEventListener("hardwareBackPress", () => {
        close();
        return true;
      });
      return () => press.remove();
    }, [part, close]),
  );
  const toolRef = (key: string) => (node: View | null) => {
    tools.current[key] = node;
  };
  const exportData = () =>
    void exportBackup(state, `webfit-jornada-${localDate()}.json`).catch((e: Error) => notify(e.message, "warning"));

  if (!part)
    return (
      <Screen
        key="frente"
        header={{
          variant: "large",
          title: TITLE,
          actions: (
            <IconButton
              ref={toolRef("ajustes")}
              icon={SlidersHorizontal}
              variant="header"
              accessibilityLabel={SETTINGS_TAB.ariaLabel}
              onPress={() => open("preferencias", "ajustes")}
            />
          ),
        }}
        withTabBar
      >
        <SpaceFace onDocuments={(from) => open("documentos", from)} toolRef={toolRef} />
      </Screen>
    );
  // A chave troca a rolagem junto: cada parte começa do alto.
  return (
    <Screen
      key={part}
      header={{
        variant: "default",
        align: "start",
        title: PART_TITLE[part],
        back: { label: `Voltar para ${TITLE}`, onPress: close, ref: back },
        actions:
          part === "preferencias" ? (
            <IconButton icon={Download} variant="header" accessibilityLabel="Exportar meus dados" onPress={exportData} />
          ) : undefined,
      }}
      withTabBar
    >
      {part === "documentos" ? <DocumentsTab /> : <SettingsTab lastBackup={lastBackup} onExport={exportData} />}
    </Screen>
  );
}
