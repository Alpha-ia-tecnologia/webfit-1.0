import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, type StyleProp, type ViewStyle } from "react-native";

/**
 * Abre lugar para o teclado: o que está dentro sobe e o campo continua à vista. No Android também, porque o app desenha
 * de borda a borda e o sistema não encolhe mais a janela sozinho. No navegador, quem cuida disso é ele.
 */
export function KeyboardRoom({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <KeyboardAvoidingView style={style} behavior={Platform.OS === "web" ? undefined : "padding"}>
      {children}
    </KeyboardAvoidingView>
  );
}
