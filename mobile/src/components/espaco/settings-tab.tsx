import { useRouter } from "expo-router";
import {
  Bell,
  Bot,
  Clock,
  Download,
  Droplets,
  EyeOff,
  HardDrive,
  MessageCircle,
  Moon,
  Ruler,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SunMoon,
  Target,
  type AppIcon,
} from "@/components/ui/icons";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { BODY_PRIVACY_COPY } from "@shared/lib/body-privacy";
import { AI_SHARE } from "@shared/lib/consent";
import { fmtNumber } from "@shared/lib/format";
import { sectionIndexOf } from "@shared/lib/profile-summary";
import {
  agentStatus,
  backupStatus,
  fmtInterval,
  inventory,
  quietLabel,
  withProfilePatch,
  type InventoryItem,
} from "@shared/lib/space";
import { THEME_COPY } from "@shared/lib/theme";
import { RestoreBackup } from "@/components/restore-backup";
import { AppText, Button, Card, Disclosure, Field, Sheet, TextField } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, RN_DARK_MODE_ENABLED, useTheme, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { AppearanceSheet } from "./appearance-sheet";
import { ServerCard } from "./server-card";
import { AccountCard } from "./account-card";
import { ServerSyncCard } from "./server-sync-card";
import { SettingGroup, StatusRow, SwitchRow, ValueRow } from "./setting-row";
import { HydrationSheet, QuietHoursSheet } from "./setting-sheets";

type ProfileSwitchKey = "hideCalories" | "hideBodyNumbers" | "remindersEnabled" | "consentAi";
/** Preferências guardadas no estado do app (não no perfil): ajuste dinâmico e comentário diário da IA. */
type StateSwitchKey = "adaptiveTargets" | "aiDailyComment";
type SwitchKey = ProfileSwitchKey | StateSwitchKey;
const isStateKey = (key: SwitchKey): key is StateSwitchKey =>
  key === "adaptiveTargets" || key === "aiDailyComment";
const CHOICES: [SwitchKey, AppIcon, string][] = [
  ["hideCalories", EyeOff, "Ocultar calorias nas telas e respostas"],
  ["hideBodyNumbers", Ruler, BODY_PRIVACY_COPY.switchLabel],
  ["remindersEnabled", Bell, "Lembretes dentro do aplicativo"],
];
const ADAPTIVE_LABEL = "Ajuste dinâmico das metas";
const DAILY_COMMENT_LABEL = "Comentários automáticos da IA";
const privacyLines = (serverSync: boolean, hasAccount: boolean): [AppIcon, string][] => [
  [
    HardDrive,
    hasAccount
      ? "Ficam neste aparelho e na sua conta deste servidor. Ao sair da conta, saem do aparelho."
      : serverSync
        ? "Ficam neste aparelho e numa cópia no banco de dados do servidor, que você pode desligar."
        : "Tudo fica neste aparelho: sem conta, sem nuvem.",
  ],
  [Sparkles, "A IA só recebe seu contexto quando você autoriza e pede uma resposta."],
  [Download, "Exporte um backup para não perder o histórico."],
];
/** Até esta largura o inventário fica em 2 colunas (como o web até 420 px). */
const NARROW_WIDTH = 420;
const IN_ANAMNESE = "Na anamnese";

/** Aba "Ajustes" (nome acessível "Ajustes e dados", SETTINGS_TAB): escolhas em lista, agente e IA, onde ficam os dados, backup e exclusão. */
export function SettingsTab({
  lastBackup,
  onExport,
}: {
  /** undefined enquanto a data é lida. */
  lastBackup: string | null | undefined;
  onExport: () => void;
}) {
  const styles = useStyles();
  const { colors, pref: themePref } = useTheme();
  const { state, commit, notify, reset, cancelAi, aiReady, aiProviders, account } = useApp();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const p = state.profile!;
  const [pending, setPending] = useState<Partial<Record<SwitchKey, boolean>>>({});
  const [sheet, setSheet] = useState<"quiet" | "water" | "appearance" | null>(null);
  const [isDeleting, setDeleting] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [busy, setBusy] = useState(false);
  const columns = width > NARROW_WIDTH ? 3 : 2;
  const items = inventory(state);
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, i) =>
    items.slice(i * columns, i * columns + columns),
  );
  const backup = lastBackup === undefined ? null : backupStatus(lastBackup);
  const status = agentStatus(aiReady, p.consentAi, aiProviders);

  const change = async (key: SwitchKey, value: boolean) => {
    setPending((current) => ({ ...current, [key]: value }));
    if (key === "consentAi" && !value) cancelAi();
    await commit(
      (s) => (isStateKey(key) ? { ...s, [key]: value } : withProfilePatch(s, { [key]: value })),
      "Preferência salva.",
    );
    setPending(({ [key]: _done, ...rest }) => rest);
  };
  const switchRow = (key: SwitchKey, icon: AppIcon, label: string) => (
    <SwitchRow
      key={key}
      icon={icon}
      label={label}
      value={pending[key] ?? (isStateKey(key) ? state[key] : p[key])}
      disabled={pending[key] !== undefined}
      onChange={(value) => void change(key, value)}
    />
  );
  const openSection = (anchor: string) =>
    router.push({ pathname: "/anamnese", params: { secao: String(sectionIndexOf(anchor)) } });
  const deleteAll = async () => {
    setBusy(true);
    try {
      setDeleting(false);
      await reset();
    } catch (e) {
      notify((e as Error).message, "warning");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card>
        <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
          Suas escolhas
        </AppText>
        <SettingGroup>
          {CHOICES.map(([key, icon, label]) => switchRow(key, icon, label))}
          <ValueRow icon={Moon} label="Horário de silêncio" value={quietLabel(p)} onPress={() => setSheet("quiet")} />
          <ValueRow
            icon={Droplets}
            label="Lembretes de água"
            value={fmtInterval(p.hydrationInterval)}
            onPress={() => setSheet("water")}
          />
          <ValueRow
            icon={Target}
            label="Metas de alimentação"
            value={IN_ANAMNESE}
            opensSheet={false}
            onPress={() => openSection("manualCalories")}
          />
          {switchRow("adaptiveTargets", SlidersHorizontal, ADAPTIVE_LABEL)}
          <ValueRow
            icon={Clock}
            label="Horários das refeições"
            value={IN_ANAMNESE}
            opensSheet={false}
            onPress={() => openSection("breakfastTime")}
          />
          {/* Tema claro/escuro (HOJE-X2): só com o tema escuro ligado; até lá o app é sempre claro. */}
          {RN_DARK_MODE_ENABLED && (
            <ValueRow
              icon={SunMoon}
              label={THEME_COPY.row}
              value={THEME_COPY.options[themePref]}
              onPress={() => setSheet("appearance")}
            />
          )}
        </SettingGroup>
      </Card>
      <Card>
        <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
          Agente e IA
        </AppText>
        <SettingGroup>
          {switchRow("consentAi", Sparkles, AI_SHARE.label)}
          {switchRow("aiDailyComment", MessageCircle, DAILY_COMMENT_LABEL)}
          <StatusRow icon={Bot} label="Agente" status={status.label} tone={status.tone} testID="agent-status" />
        </SettingGroup>
        {/* Recolhido quando conectado; abre sozinho sem conexão (a chave remonta ao mudar). */}
        <Disclosure key={aiReady ? "ready" : "offline"} title="Avançado: servidor do agente" defaultOpen={!aiReady}>
          <ServerCard embedded />
        </Disclosure>
      </Card>
      {account && <AccountCard account={account} />}
      <ServerSyncCard />
      <Card style={styles.dataCard}>
        <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
          Onde ficam meus dados?
        </AppText>
        <View style={styles.lines}>
          {privacyLines(state.serverSync, !!account).map(([Icon, text]) => (
            <View key={text} style={styles.line}>
              <View style={styles.lineIcon}>
                <Icon size={18} color={colors.text} />
              </View>
              <AppText style={styles.grow}>
                {text}
              </AppText>
            </View>
          ))}
        </View>
        {backup && (
          <View
            style={styles.backup}
            accessible
            accessibilityLabel={backup.label}
          >
            <ShieldCheck size={20} color={colors.text} />
            <AppText size={fontSize.md}>
              {backup.label}
            </AppText>
          </View>
        )}
        <View style={styles.inventory}>
          {rows.map((row) => (
            <View key={row.map((item) => item.key).join("-")} style={styles.inventoryRow}>
              {row.map((item) => (
                <InventoryTile key={item.key} item={item} />
              ))}
            </View>
          ))}
        </View>
        <View style={styles.dataActions}>
          <Button label="Exportar backup" variant="secondary" icon={Download} onPress={onExport} />
          <RestoreBackup />
        </View>
        <Disclosure title="Saiba mais sobre seus dados">
          <AppText size={fontSize.md}>
            As respostas, mensagens, registros e arquivos ficam no armazenamento deste aparelho.
            Não há conta nem sincronização entre dispositivos; a cópia no servidor só existe se
            você ligá-la acima.
          </AppText>
          <AppText size={fontSize.md}>
            Desinstalar o aplicativo ou limpar seus dados apaga o histórico. Exporte uma cópia
            quando precisar preservá-lo.
          </AppText>
          <AppText size={fontSize.md}>
            Ao usar a IA com sua autorização, o contexto da anamnese, registros recentes e arquivos
            escolhidos são enviados. {AI_SHARE.receiver} {AI_SHARE.voice} O servidor do WebFit
            encaminha a solicitação e não grava seu conteúdo.
          </AppText>
          <AppText size={fontSize.md}>
            O arquivo exportado contém os dados e anexos, sem proteção por senha. Guarde-o em um
            local de sua confiança.
          </AppText>
        </Disclosure>
      </Card>
      <Card>
        <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
          Apagar dados
        </AppText>
        <AppText size={fontSize.sm} color={colors.muted}>
          Remove tudo deste aparelho{state.serverSync ? " e a cópia no servidor" : ""}. Não apaga
          backups exportados nem o que já foi enviado à IA.
        </AppText>
        <Button
          label="Excluir todos os meus dados"
          variant="text"
          tone="danger"
          onPress={() => setDeleting(true)}
        />
      </Card>

      {sheet === "quiet" && <QuietHoursSheet onClose={() => setSheet(null)} />}
      {sheet === "water" && <HydrationSheet onClose={() => setSheet(null)} />}
      {RN_DARK_MODE_ENABLED && sheet === "appearance" && <AppearanceSheet onClose={() => setSheet(null)} />}
      <Sheet
        visible={isDeleting}
        title="Excluir todos os dados locais"
        onClose={() => setDeleting(false)}
        footer={
          <Button
            label="Excluir e recomeçar"
            variant="danger"
            wide
            disabled={deleteText !== "EXCLUIR" || busy}
            onPress={() => void deleteAll()}
          />
        }
      >
        <AppText lineHeight={21}>
          Esta ação apaga sua anamnese, diário, medidas, combinados, conversas, exames e consultas
          deste aparelho{state.serverSync ? ", e também a cópia no servidor" : ""}. Ela não apaga
          cópias exportadas nem dados já enviados ao provedor de IA.
        </AppText>
        <Field label="Digite EXCLUIR para confirmar">
          <TextField
            value={deleteText}
            onChangeText={setDeleteText}
            autoCapitalize="characters"
            accessibilityLabel="Digite EXCLUIR para confirmar"
          />
        </Field>
      </Sheet>
    </>
  );
}

function InventoryTile({ item }: { item: InventoryItem }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View
      style={styles.tile}
      accessible
      accessibilityLabel={`${item.label}: ${fmtNumber(item.count)}`}
    >
      <AppText size={fontSize.sm} color={colors.muted} numberOfLines={1}>
        {item.label}
      </AppText>
      <AppText heading size={fontSize.xl} style={styles.tabular}>
        {fmtNumber(item.count)}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  grow: { flex: 1, minWidth: 0 },
  dataCard: { gap: 14 },
  lines: { gap: 10 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  lineIcon: { paddingTop: 2 },
  backup: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6 },
  inventory: { gap: 14 },
  inventoryRow: { flexDirection: "row", gap: 16 },
  tile: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ["tabular-nums"] },
  dataActions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
}));
