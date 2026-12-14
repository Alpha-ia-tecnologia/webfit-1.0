import { usePathname } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from "expo-router/ui";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PhosphorName } from "@shared/design/phosphor";
import { GuidePeek } from "@/components/hoje/guide-peek";
import { QuickLogSheet } from "@/components/quick/quick-log-sheet";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { tableOf } from "@/state/table-look";
import { LookProvider, makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** [rota, caminho, nome acessível, rótulo curto, ícone]: a mesa fica no meio, onde o polegar já está. */
const TABS: readonly (readonly [string, "/" | "/diario" | "/agente" | "/evolucao" | "/espaco", string, string, PhosphorName])[] = [
  ["evolucao", "/evolucao", "Evolução", "Evolução", "chartBar"],
  ["agente", "/agente", "Meu agente", "Agente", "chatCircle"],
  ["index", "/", "Hoje", "Hoje", "forkKnife"],
  ["diario", "/diario", "Diário", "Diário", "bookOpen"],
  ["espaco", "/espaco", "Meu espaço", "Espaço", "user"],
];
const TAB_PATHS: ReadonlySet<string> = new Set(TABS.map(([, href]) => href));

/**
 * Barra de baixo (BottomNav do web): a mesa no meio, quatro ícones em volta e o nome só na aba aberta. No Hoje ela dá
 * lugar à barra da própria mesa (mesa/dock.tsx), que tem o botão grande no mesmo ponto. O voltar do Android leva à mesa.
 */
export function AppTabs() {
  const styles = useStyles();
  return (
    <Tabs options={{ backBehavior: "initialRoute" }}>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <BottomBar>
          {TABS.map(([name, href, label, short, icon]) => (
            <TabTrigger key={name} name={name} href={href} asChild>
              <TabButton label={label} short={short} icon={icon} />
            </TabTrigger>
          ))}
        </BottomBar>
      </TabList>
    </Tabs>
  );
}

/** A barra veste sempre a mesa; a folha do registro rápido segue o visual da aba aberta. */
function BottomBar({ children }: { children?: ReactNode }) {
  const { clock, isQuickOpen, setQuickOpen } = useApp();
  const pathname = usePathname();
  // Uma tela por cima das abas não muda o que ficou atrás.
  const [tabPath, setTabPath] = useState(pathname);
  if (pathname !== tabPath && TAB_PATHS.has(pathname)) setTabPath(pathname);
  const table = tableOf(tabPath, clock);
  return (
    <>
      <LookProvider look={table ?? "papel"}>
        <GuidePeek pathname={pathname} />
        {/* As abas continuam montadas no Hoje: é por elas que o expo-router conhece as rotas. */}
        <BarContent isHidden={tabPath === "/"}>{children}</BarContent>
      </LookProvider>
      <LookProvider look={table}>
        <QuickLogSheet visible={isQuickOpen} onClose={() => setQuickOpen(false)} />
      </LookProvider>
    </>
  );
}

function BarContent({ children, isHidden }: { children?: ReactNode; isHidden: boolean }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: BAR_PADDING_BOTTOM + insets.bottom }, isHidden && styles.hidden]} accessibilityRole="tablist">
      {children}
    </View>
  );
}

type TabButtonProps = TabTriggerSlotProps & { label: string; short: string; icon: PhosphorName };

function TabButton({ label, short, icon, isFocused, ...rest }: TabButtonProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isActive = !!isFocused;
  return (
    <Pressable
      {...rest}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive }}
      // O react-native-web não traduz accessibilityState: a aba ativa precisa do aria-selected explícito.
      aria-selected={isActive}
      style={({ pressed }) => [icon === "forkKnife" ? styles.table : styles.tab, pressed && styles.pressed]}
    >
      <View testID={isActive ? "tab-active" : undefined}>
        <Phosphor name={icon} size={28} weight={isActive ? "regular" : "light"} color={icon === "forkKnife" ? colors.onAction : isActive ? colors.text : colors.inkOff} />
      </View>
      {isActive && icon !== "forkKnife" ? (
        <AppText size={fontSize["2xs"]} lineHeight={13.8} numberOfLines={1}>
          {short}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** Respiro abaixo das abas, somado à área segura do aparelho: 68 px de altura no total, como no web. */
const BAR_PADDING_BOTTOM = 8;

const useStyles = makeStyles((colors) => ({
  slot: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.tableLine,
  },
  hidden: { display: "none" },
  tab: { flex: 1, minWidth: 44, height: 52, alignItems: "center", justifyContent: "center", gap: 2 },
  /** O mesmo botão redondo da barra da mesa, no mesmo ponto da tela. */
  table: { width: 56, height: 56, marginHorizontal: 8, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.action },
  pressed: { transform: [{ scale: 0.95 }] },
}));
