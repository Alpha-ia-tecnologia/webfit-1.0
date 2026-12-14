import type { FoodArt as FoodArtName } from "../lib/food-art";

/** Os arquivos ficam fora do JavaScript: o navegador só baixa os desenhos que a tela mostra. */
const FILES = import.meta.glob<string>("../assets/food/*.svg", { eager: true, query: "?url&no-inline", import: "default" });
const urlOf = (art: FoodArtName) => FILES[`../assets/food/${art}.svg`];

/**
 * Um alimento desenhado (Noto). Só enfeite: o nome está no texto ou no botão ao lado. `isIdle` é a comida que
 * ainda não veio, em cinza e apagada.
 */
export function FoodArt({ art, isIdle = false }: { art: FoodArtName; isIdle?: boolean }) {
  return <img className={isIdle ? "food-art is-idle" : "food-art"} src={urlOf(art)} alt="" draggable={false} />;
}

/** Os alimentos de uma refeição, lado a lado. */
export function FoodArtRow({ arts }: { arts: readonly FoodArtName[] }) {
  if (!arts.length) return null;
  return (
    <span className="food-art-row" aria-hidden="true">
      {arts.map((art) => (
        <FoodArt key={art} art={art} />
      ))}
    </span>
  );
}
