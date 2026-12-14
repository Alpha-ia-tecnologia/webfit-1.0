// Gera src/design/food-drawings.ts a partir de src/assets/food/*.svg (Noto Emoji, Google, Apache-2.0).
// A web usa os arquivos .svg; o app nativo não abre arquivo .svg, então lê o mesmo desenho como texto.
// Uso: node --import tsx scripts/build-food-art.ts   (tests/food-art.test.ts falha se os dois divergirem)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ART_DIR = path.join(ROOT, "src/assets/food");
export const DRAWINGS_FILE = path.join(ROOT, "src/design/food-drawings.ts");

export function renderDrawings(): string {
  const lines = readdirSync(ART_DIR)
    .filter((file) => file.endsWith(".svg"))
    .sort()
    .map((file) => `  "${file.slice(0, -4)}":\n    ${JSON.stringify(readFileSync(path.join(ART_DIR, file), "utf8").trim())},`);
  return [
    "/* Gerado por scripts/build-food-art.ts a partir de src/assets/food. Não edite à mão. */",
    'import type { FoodArt } from "../lib/food-art";',
    "",
    "export const FOOD_DRAWINGS: Record<FoodArt, string> = {",
    ...lines,
    "};",
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(DRAWINGS_FILE, renderDrawings());
  console.log(path.relative(ROOT, DRAWINGS_FILE));
}
