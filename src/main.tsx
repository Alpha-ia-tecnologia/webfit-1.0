// Primeiro: o zod não testa `new Function` sob a CSP (ver o arquivo).
import "./lib/zod-csp";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { initTheme } from "./lib/theme-dom";
// A fonte do app, num peso só (nada é negrito), servida localmente para caber na CSP font-src 'self'.
import "@fontsource/alegreya-sans/latin-400.css";
import "./styles/tokens.css";
import "./index.css";
import "./styles/mesa.css";

// Tema escolhido em Aparência ("Claro"/"Escuro") antes do primeiro desenho; "Sistema" é só CSS.
initTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
