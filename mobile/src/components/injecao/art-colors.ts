import { useTheme } from "@/theme/theme";
import { themeColors, type ColorScheme } from "@/theme/tokens";

const LIGHT = themeColors("light");

/**
 * Arte da medicação (decisão 8.9 do tema escuro): a seringa e os traços dela usam as cores do tema claro nos
 * dois temas, para graduações e unidades se lerem sempre do mesmo jeito; só o papel (artPaper) escurece um
 * pouco no escuro.
 */
export const ART = {
  artPaper: LIGHT.artPaper,
  artInk: LIGHT.plateInk,
  artLine: LIGHT.artLine,
  artMid: LIGHT.artMid,
  artSoft: LIGHT.artSoft,
  artFaint: LIGHT.artFaint,
  artMuted: LIGHT.artMuted,
  /** O que está no frasco e na seringa. */
  liquid: LIGHT.waterDeep,
  /** Tampa da agulha, laranja como a de verdade. */
  cap: LIGHT.orange500,
  capLine: LIGHT.orange700,
  capGrip: LIGHT.orange200,
};
export type ArtColors = typeof ART;

const DARK_ART: ArtColors = { ...ART, artPaper: themeColors("dark").artPaper };

/** Cores da arte num tema (as mesmas instâncias sempre). */
export function artColors(scheme: ColorScheme): ArtColors {
  return scheme === "dark" ? DARK_ART : ART;
}

/** Cores da arte no tema atual (para o papel, que muda no escuro). */
export function useArtColors(): ArtColors {
  return artColors(useTheme().scheme);
}
