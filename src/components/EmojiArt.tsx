import type { CSSProperties } from "react";
import { emojiArt } from "../lib/emoji-art";
import { FoodArt } from "./FoodArt";
import { Phosphor } from "./icons";

/** O desenho no lugar do emoji: comida em Noto, o resto no ícone fino. Sempre enfeite; sem desenho, nada aparece. */
export function EmojiArt({ emoji, size = 22 }: { emoji: string; size?: number }) {
  const art = emojiArt(emoji);
  if (!art) return null;
  return (
    <span className="emoji-art" style={{ "--art": `${size}px` } as CSSProperties} aria-hidden="true">
      {"food" in art ? <FoodArt art={art.food} /> : <Phosphor name={art.icon} size={size} />}
    </span>
  );
}
