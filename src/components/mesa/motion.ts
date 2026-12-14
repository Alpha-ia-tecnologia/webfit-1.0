/** Os movimentos da mesa única: o que chega ao prato, o que vai para o fio do dia e o prato que muda de forma. */
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const FLIGHT_MS = 520;
const SAVE_MS = 620;
const MORPH_MS = 520;
/** Espera pelo lugar de chegada, que só existe depois que o registro entra no dia. */
const LANDING_TRIES = 20;

export const isStill = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

const middle = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

/** O elemento, já no lugar dele, vem voando de `from` numa curva suave. */
export function arriveFrom(element: HTMLElement, from: DOMRect, delay = 0): void {
  if (isStill()) return;
  const to = element.getBoundingClientRect();
  if (!to.width) return;
  const a = middle(from);
  const b = middle(to);
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const size = Math.max(0.4, Math.min(1.2, from.height / to.height));
  element.animate(
    [
      { translate: `${dx}px ${dy}px`, scale: size, rotate: "0deg" },
      { translate: `${dx / 2}px ${dy / 2 - 46}px`, scale: (size + 1) / 1.8, rotate: "12deg", offset: 0.5, easing: "ease-in" },
      { translate: "0 0", scale: 1, rotate: "0deg" },
    ],
    { duration: FLIGHT_MS, delay, easing: "ease-out", fill: "backwards" },
  );
}

/** O mesmo prato em outra forma: a nova sai do tamanho e do lugar da antiga. */
export function morphFrom(element: HTMLElement, from: DOMRect): void {
  if (isStill()) return;
  const to = element.getBoundingClientRect();
  if (!to.width) return;
  const a = middle(from);
  const b = middle(to);
  element.animate(
    [{ translate: `${a.x - b.x}px ${a.y - b.y}px`, scale: from.width / to.width }, { translate: "0 0", scale: 1 }],
    { duration: MORPH_MS, easing: EASE },
  );
}

/**
 * Uma cópia do elemento, tirada agora, que depois voa até onde `target` aparecer, encolhendo. Quem chama guarda a cópia
 * antes de mudar a tela e só solta se o registro entrou no dia.
 */
export function lift(element: HTMLElement | null | undefined): (target: () => Element | null) => void {
  const from = element?.getBoundingClientRect();
  if (!element || !from?.width || isStill()) return () => {};
  const copy = element.cloneNode(true) as HTMLElement;
  copy.style.cssText = "position:absolute;inset:0;width:100%;height:100%;margin:0;transform:none;translate:none;scale:none";
  // O fundo do pano dá à cópia a mesma sombra de louça, fora da mesa.
  const layer = document.createElement("div");
  layer.className = "table-flight";
  layer.inert = true;
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px`;
  layer.append(copy);
  return (target) => {
    document.body.append(layer);
    let tries = 0;
    const land = () => {
      const end = target()?.getBoundingClientRect();
      if (!end?.width) {
        if (++tries > LANDING_TRIES) layer.remove();
        else requestAnimationFrame(land);
        return;
      }
      const a = middle(from);
      const b = middle(end);
      const size = end.width / from.width;
      const flight = layer.animate(
        [
          { transform: "none" },
          {
            transform: `translate(${(b.x - a.x) / 2}px, ${(b.y - a.y) / 2 - 30}px) scale(${(1 + size) / 2.4})`,
            offset: 0.5,
            easing: "ease-in",
          },
          { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(${size})` },
        ],
        { duration: SAVE_MS, easing: "ease-out" },
      );
      flight.onfinish = flight.oncancel = () => layer.remove();
    };
    requestAnimationFrame(land);
  };
}
