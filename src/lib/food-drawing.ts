/** Prepara um desenho de src/design/food-drawings.ts para o app nativo, que não tem o filtro de cinza do CSS. */

const channels = (hex: string) => {
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number];
};

/** A comida que ainda não veio: cada cor vira o cinza de mesma luminosidade, como o grayscale(1) do CSS. */
export function greyDrawing(svg: string): string {
  return svg.replace(/="#([0-9a-f]{6}|[0-9a-f]{3})"/gi, (_, hex: string) => {
    const [red, green, blue] = channels(hex);
    const level = Math.round(0.2126 * red + 0.7152 * green + 0.0722 * blue);
    return `="#${level.toString(16).padStart(2, "0").repeat(3)}"`;
  });
}

/** Nomes de degradê só deste desenho: na mesma página, dois `id="a"` usariam as cores do primeiro. */
export const scopeDrawing = (svg: string, scope: string): string =>
  svg.replace(/(id="|url\(#)([\w-]+)/g, (_, before: string, id: string) => `${before}${id}-${scope}`);
