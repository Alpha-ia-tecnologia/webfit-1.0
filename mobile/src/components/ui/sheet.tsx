import { KeyboardRoom } from "@/components/ui/keyboard-room";
import { X } from "@/components/ui/icons";
import type { ReactNode, Ref } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { TableKey } from "@shared/lib/plate";
import { srOnly } from "@/components/refeicao/web-a11y";
import { LookProvider, makeStyles } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { IconButton } from "./icon-button";
import { AppText } from "./text";

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Conteúdo fixo abaixo da rolagem (ex.: botão de salvar). */
  footer?: ReactNode;
  /** Tela cheia na cor da página, sem alça (modo preparo). */
  immersive?: boolean;
  /**
   * Chamado quando a folha terminou de sair (Modal.onDismiss: no iOS depois da animação; o web também
   * chama; o Android nunca). Serve para abrir outra folha só depois desta, o que o iOS exige.
   */
  onDismiss?: () => void;
  /** Título focável (tabIndex -1): quem abre a folha pode levar o foco a ele ("Ver lista" da Dieta). */
  titleRef?: Ref<View>;
  /** Veste a folha com a mesa numa tela que não a usa ("Registrar água" pelo Registro rápido). */
  look?: TableKey;
  /** Só a alça no alto, que também fecha; o título fica para o leitor de tela ("Registrar água"). */
  isBare?: boolean;
};

/** Sobre a mesa, a folha segue a mesa da tela. */
export function Sheet({ look, ...props }: Props) {
  return (
    <LookProvider look={look ?? null}>
      <SheetPanel {...props} />
    </LookProvider>
  );
}

/**
 * Painel inferior que substitui o .modal do web: título, fechar e conteúdo rolável.
 *
 * Teclado: "padding" nas duas plataformas. No Android a folha é uma janela de diálogo de ponta a ponta
 * (navigationBarTranslucent), e nela o adjustResize não encolhe a janela: sem o padding, o teclado
 * cobriria o campo e o botão do rodapé (descrever refeição, perguntas do relatório, estoque, medidas).
 * Se a janela encolher mesmo assim, a sobreposição medida é 0 e nada muda.
 */
function SheetPanel({ visible, title, onClose, children, footer, immersive = false, onDismiss, titleRef, isBare = false }: Omit<Props, "look">) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onDismiss={onDismiss}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* No Android a folha é outra janela: os gestos dela (anel, fitas) precisam da própria raiz. */}
      <GestureHandlerRootView style={styles.root}>
        <KeyboardRoom style={styles.fill}>
          <Pressable
            style={styles.overlay}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fechar painel"
          />
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 12) + 8 },
              immersive && [styles.immersive, { paddingTop: insets.top + 12 }],
            ]}
            accessibilityViewIsModal
            testID={immersive ? "sheet-immersive" : undefined}
          >
            {immersive || isBare ? null : <View style={styles.grabber} />}
            {isBare ? (
              <>
                <AppText style={srOnly} accessibilityRole="header">
                  {title}
                </AppText>
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={styles.handle}>
                  <View style={styles.grabber} />
                </Pressable>
              </>
            ) : (
              <View style={styles.head}>
                {titleRef ? (
                  <View ref={titleRef} accessible accessibilityRole="header" tabIndex={-1} style={styles.title}>
                    <AppText heading size={fontSize["2xl"]}>
                      {title}
                    </AppText>
                  </View>
                ) : (
                  <AppText
                    heading
                    size={fontSize["2xl"]}
                    style={styles.title}
                    accessibilityRole="header"
                  >
                    {title}
                  </AppText>
                )}
                <IconButton
                  icon={X}
                  accessibilityLabel="Fechar"
                  onPress={onClose}
                />
              </View>
            )}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.content, isBare && styles.contentBare]}
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </KeyboardRoom>
      </GestureHandlerRootView>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  fill: { flex: 1, justifyContent: "flex-end" },
  overlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: colors.scrim,
  },
  sheet: {
    maxHeight: "92%",
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  immersive: {
    flex: 1,
    maxHeight: "100%",
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    backgroundColor: colors.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginBottom: 10,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1 },
  /** Alça que fecha: 44 px de toque no alto da folha. */
  handle: { alignSelf: "center", alignItems: "center", width: 96, height: 44, marginTop: -10, paddingTop: 12 },
  content: { paddingTop: 16, paddingBottom: 8, gap: 16 },
  contentBare: { paddingTop: 0 },
  footer: { paddingTop: 12 },
}));
