import "@/polyfills";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from "@expo-google-fonts/inter";
import { AlegreyaSans_400Regular } from "@expo-google-fonts/alegreya-sans/400Regular";
import { PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from "@expo-google-fonts/plus-jakarta-sans";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider } from "@/state/app-context";
import { LookProvider, ThemeProvider, useTheme } from "@/theme/theme";

SplashScreen.preventAutoHideAsync();

/** Raiz: fontes da marca, tema, áreas seguras, estado do app e a pilha de telas (abas + telas cheias). */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    AlegreyaSans_400Regular,
  });
  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider>
      <LookProvider look="papel">
        <ThemedRoot />
      </LookProvider>
    </ThemeProvider>
  );
}

/** Fundo da raiz e das telas e a barra de status na mesa (a clara enquanto o tema escuro está desligado). */
function ThemedRoot() {
  const { scheme, colors } = useTheme();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar style={scheme === "escura" ? "light" : "dark"} />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: "slide_from_right" }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="anamnese" options={{ animation: "fade", gestureEnabled: false }} />
            <Stack.Screen name="dieta" />
            <Stack.Screen name="despensa" />
            <Stack.Screen name="refeicao" />
            <Stack.Screen name="injecao" />
            <Stack.Screen name="notificacoes" />
          </Stack>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
