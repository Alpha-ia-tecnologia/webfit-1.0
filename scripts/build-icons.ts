// Ícones do app instalado (manifest, HOJE-13) e do app de celular, gerados neste computador a partir do LogoMark.
// Uso (uma vez; os PNGs vão para o repositório): CHANNEL=chrome node --import tsx scripts/build-icons.ts
// Nada é baixado: o SVG vem do próprio componente e a captura é feita pelo Playwright local.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "@playwright/test";
import { LogoMark } from "../src/components/Logo";
import { palette } from "../src/design/tokens";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "public/icons");
const MOBILE = path.join(ROOT, "mobile/assets/images");

interface IconSpec {
  dir: string;
  file: string;
  size: number;
  /** Largura do símbolo em relação ao quadro. */
  scale: number;
  /** Fundo branco (maskable) ou transparente. */
  isOpaque: boolean;
  /** Uma cor só: o Android pinta o desenho conforme o papel de parede. */
  isMonochrome?: boolean;
}

// O maskable pode ser recortado em círculo: o símbolo (118×100) cabe no círculo central de 80 %
// quando a diagonal ≤ 0,8 do quadro, ou seja, largura ≤ 0,8 / √(1 + (100/118)²) ≈ 0,61.
const ICONS: readonly IconSpec[] = [
  { dir: WEB, file: "icon-192.png", size: 192, scale: 0.86, isOpaque: false },
  { dir: WEB, file: "icon-512.png", size: 512, scale: 0.86, isOpaque: false },
  { dir: WEB, file: "icon-maskable-512.png", size: 512, scale: 0.58, isOpaque: true },
  // App de celular (mobile/app.json). No ícone adaptável do Android só o círculo central de 66/108
  // do quadro aparece sempre: largura ≤ 0,61 / √(1 + (100/118)²) ≈ 0,46.
  { dir: MOBILE, file: "icon.png", size: 1024, scale: 0.68, isOpaque: true },
  { dir: MOBILE, file: "android-icon-foreground.png", size: 1024, scale: 0.46, isOpaque: false },
  { dir: MOBILE, file: "android-icon-monochrome.png", size: 1024, scale: 0.46, isOpaque: false, isMonochrome: true },
  { dir: MOBILE, file: "splash-icon.png", size: 512, scale: 0.96, isOpaque: false },
  { dir: MOBILE, file: "favicon.png", size: 48, scale: 0.92, isOpaque: false },
];

function pageFor(icon: IconSpec): string {
  const svg = renderToStaticMarkup(createElement(LogoMark, { size: Math.round(icon.size * icon.scale) }));
  const background = icon.isOpaque ? palette.white : "transparent";
  // Cores literais da marca: o LogoMark lê --wf-emerald/--wf-blue, definidas aqui.
  return `<!doctype html><html><head><style>
    :root { --wf-emerald: ${icon.isMonochrome ? palette.white : palette.emerald};
      --wf-blue: ${icon.isMonochrome ? palette.white : palette.blue}; }
    html, body { margin: 0; background: transparent; }
    #box { width: ${icon.size}px; height: ${icon.size}px; display: flex; align-items: center;
      justify-content: center; background: ${background}; }
    svg { display: block; }
  </style></head><body><div id="box">${svg}</div></body></html>`;
}

mkdirSync(WEB, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1100 }, deviceScaleFactor: 1 });
  for (const icon of ICONS) {
    await page.setContent(pageFor(icon));
    const target = path.join(icon.dir, icon.file);
    await page.locator("#box").screenshot({ path: target, omitBackground: !icon.isOpaque });
    console.log(`${icon.file}: ${icon.size}×${icon.size}`);
  }
} finally {
  await browser.close();
}
