import type { CSSProperties } from "react";
import { emojiArt } from "../../lib/emoji-art";
import { EmojiArt } from "../EmojiArt";
import type { AppIcon } from "../icons";
import "./Meal.css";

/** Lado do espaço reservado em px; o desenho ocupa 72% dele. */
export type GlyphSize = 28 | 34 | 40 | 44 | 48 | 56;
/** Fundo do bloco: neutro (surface-3) ou o tom da refeição (café âmbar, almoço menta…). */
export type GlyphTone = "surface" | "amber" | "mint" | "sky" | "indigo" | "mind";

const ART_SHARE = 0.72;
const ICON_PX: Record<GlyphSize, number> = { 28: 18, 34: 22, 40: 24, 44: 24, 48: 26, 56: 28 };

type Props = {
  /** Emoji do alimento/refeição (food-glyph.ts); null/ausente usa o ícone. */
  glyph?: string | null;
  /** Ícone de reserva (ex.: o da refeição). */
  icon?: AppIcon;
  size?: GlyphSize;
  tone?: GlyphTone;
  shape?: "tile" | "circle";
  /** Borda de 1 px no tom (grupo do Diário, item da Dieta). */
  bordered?: boolean;
  /** Anel da cor do cartão. */
  ring?: boolean;
  className?: string;
};

/** Desenho do alimento (ou um ícone). Sempre decorativo: o texto ao lado diz o que é. */
export function FoodGlyph({
  glyph,
  icon: Icon,
  size = 44,
  tone = "surface",
  shape = "tile",
  bordered = false,
  ring = false,
  className,
}: Props) {
  const style = { "--glyph-size": `${size}px` } as CSSProperties;
  const classes = [
    "food-glyph",
    `is-${size}`,
    `tone-${tone}`,
    shape === "circle" ? "is-circle" : "",
    bordered ? "is-bordered" : "",
    ring ? "has-ring" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={classes} style={style} aria-hidden="true">
      {glyph && emojiArt(glyph) ? (
        <EmojiArt emoji={glyph} size={Math.round(size * ART_SHARE)} />
      ) : Icon ? (
        <Icon size={ICON_PX[size]} />
      ) : null}
    </span>
  );
}

/** Até 3 alimentos lado a lado (refeição recolhida da Dieta). */
export function GlyphStack({ glyphs, size = 34 }: { glyphs: readonly string[]; size?: GlyphSize }) {
  const shown = glyphs.slice(0, 3);
  if (!shown.length) return null;
  return (
    <span className="glyph-stack" aria-hidden="true">
      {shown.map((glyph, i) => (
        <FoodGlyph key={`${glyph}-${i}`} glyph={glyph} size={size} shape="circle" ring />
      ))}
    </span>
  );
}
