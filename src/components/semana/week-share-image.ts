import { mesa } from "../../design/tokens";
import type { WeekShare } from "../../lib/week-share";

/**
 * Imagem opcional de "Sua semana" (EVOL-05/SIS-13), desenhada num canvas neste aparelho: nada é
 * buscado na rede e nada sai daqui sem a pessoa baixar ou compartilhar. Sempre na mesa clara
 * (tokens.ts), com só os blocos seguros de weekShare: nunca peso, calorias, medicação, humor ou sono.
 */
export const SHARE_IMAGE_ERROR = "Não foi possível criar a imagem neste navegador.";

const WIDTH = 1080;
const HEIGHT = 1350;
const PAD = 88;
const TITLE_BASELINE = 196;
const TILE_TOP = 344;
const TILE_HEIGHT = 236;
/** Diâmetro do desenho de cada bloco; o texto começa depois dele. */
const ART = 148;
const ART_GAP = 32;
const WIN_LINE = 50;
const WIN_GAP = 22;
const WIN_MAX_LINES = 2;
const FOOTER_BASELINE = 1282;
/** Os textos das conquistas param antes do rodapé. */
const WINS_BOTTOM = 1222;
const FAMILY = '"Alegreya Sans", system-ui, sans-serif';
const font = (size: number) => `400 ${size}px ${FAMILY}`;

type Ctx = CanvasRenderingContext2D;

function roundedRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Quebra por palavras em até `maxLines` linhas; a última ganha "…" quando sobra texto. */
function wrapLines(ctx: Ctx, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(candidate).width <= maxWidth) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1] ?? "";
  while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1).trimEnd();
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

function drawText(ctx: Ctx, text: string, x: number, y: number, size: number, color: string) {
  ctx.font = font(size);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawLine(ctx: Ctx, y: number) {
  ctx.fillStyle = mesa.panelLine;
  ctx.fillRect(PAD, y, WIDTH - PAD * 2, 2);
}

/** Marca (os mesmos traços de Logo.tsx, num quadro de 118 × 100) com o canto superior direito em `right`, `top`. */
function drawLogo(ctx: Ctx, right: number, top: number, width: number) {
  ctx.save();
  ctx.translate(right - width, top);
  ctx.scale(width / 118, width / 118);
  ctx.fillStyle = mesa.logoGreen;
  for (const x of [9, 29, 49]) {
    ctx.save();
    ctx.translate(x + 7, 52);
    ctx.rotate((22 * Math.PI) / 180);
    roundedRect(ctx, -7, -30, 14, 60, 7);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.transform(1, 0, Math.tan((-22 * Math.PI) / 180), 1, 0, 0);
  ctx.fillStyle = mesa.logoBlue;
  for (const y of [14, 33]) {
    roundedRect(ctx, 88, y, 32, 12, 6);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawHeader(ctx: Ctx, share: WeekShare) {
  drawLogo(ctx, WIDTH - PAD, 122, 108);
  drawText(ctx, "Minha semana", PAD, TITLE_BASELINE, 104, mesa.ink);
  drawText(ctx, share.range, PAD, TITLE_BASELINE + 66, 46, mesa.ink2);
}

const circle = (ctx: Ctx, cx: number, cy: number, r: number, color: string) => {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
};

/** Anel de "5 de 7": uma fatia por dia quando são poucas, arco contínuo quando são muitas. */
function drawRing(ctx: Ctx, cx: number, cy: number, done: number, total: number) {
  const radius = ART / 2 - 9;
  const arc = (from: number, to: number, color: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, from, to);
    ctx.lineWidth = 18;
    ctx.lineCap = "butt";
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const start = -Math.PI / 2;
  if (total <= 7) {
    const slice = (Math.PI * 2) / total;
    const gap = total > 1 ? 0.07 : 0;
    for (let i = 0; i < total; i += 1) {
      arc(start + i * slice + gap, start + (i + 1) * slice - gap, i < done ? mesa.fill : mesa.line);
    }
    return;
  }
  arc(start, start + Math.PI * 2, mesa.line);
  if (done > 0) arc(start, start + Math.PI * 2 * Math.min(1, done / total), mesa.fill);
}

/** Copo d'água, o mesmo do Hoje: vidro claro, água até dois terços. */
function drawCup(ctx: Ctx, cx: number, cy: number) {
  const top = cy - ART / 2;
  const bottom = cy + ART / 2;
  const halfAt = (y: number) => 56 - (14 * (y - top)) / ART;
  const body = (from: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - halfAt(from), from);
    ctx.lineTo(cx + halfAt(from), from);
    ctx.lineTo(cx + halfAt(bottom), bottom - 14);
    ctx.quadraticCurveTo(cx + halfAt(bottom), bottom, cx + halfAt(bottom) - 14, bottom);
    ctx.lineTo(cx - halfAt(bottom) + 14, bottom);
    ctx.quadraticCurveTo(cx - halfAt(bottom), bottom, cx - halfAt(bottom), bottom - 14);
    ctx.closePath();
  };
  body(top);
  ctx.fillStyle = mesa.glass;
  ctx.fill();
  body(top + ART / 3);
  ctx.fillStyle = mesa.water;
  ctx.fill();
  ctx.fillStyle = mesa.waterDeep;
  ctx.fillRect(cx - halfAt(top + ART / 3), top + ART / 3, halfAt(top + ART / 3) * 2, 8);
  body(top);
  ctx.lineWidth = 4;
  ctx.strokeStyle = mesa.glassRim;
  ctx.stroke();
}

/** Prato visto de cima, com os três macros nas cores dos alimentos. */
function drawPlate(ctx: Ctx, cx: number, cy: number) {
  circle(ctx, cx, cy, ART / 2, mesa.panelLine);
  circle(ctx, cx, cy, ART / 2 - 4, mesa.panel2);
  circle(ctx, cx, cy, ART / 2 - 20, mesa.page);
  circle(ctx, cx - 18, cy - 14, 22, mesa.protein);
  circle(ctx, cx + 22, cy - 6, 17, mesa.fat);
  circle(ctx, cx - 2, cy + 24, 15, mesa.carbs);
}

/** Blocos 2 × 2 separados por linhas, cada um com o seu desenho; devolve a altura ocupada. */
function drawTiles(ctx: Ctx, tiles: WeekShare["tiles"]): number {
  const width = (WIDTH - PAD * 2) / 2;
  const textWidth = width - ART - ART_GAP - 16;
  tiles.forEach((tile, i) => {
    const x = PAD + (i % 2) * width;
    const y = TILE_TOP + Math.floor(i / 2) * TILE_HEIGHT;
    if (i % 2 === 0) drawLine(ctx, y);
    const cx = x + ART / 2;
    const cy = y + TILE_HEIGHT / 2;
    const ratio = /^(\d+) de (\d+)$/.exec(tile.value);
    if (tile.key === "agua") drawCup(ctx, cx, cy);
    else if (tile.key === "refeicoes") drawPlate(ctx, cx, cy);
    else if (ratio) drawRing(ctx, cx, cy, Number(ratio[1]), Number(ratio[2]));
    const textX = x + ART + ART_GAP;
    // Número primeiro, o que ele conta embaixo; o bloco sem detalhe fica centrado na mesma altura.
    const first = tile.detail ? cy - 2 : cy + 16;
    drawText(ctx, tile.value, textX, first, 64, mesa.ink);
    const under = [tile.label, tile.detail].filter((text): text is string => Boolean(text));
    under.forEach((text, line) => {
      ctx.font = font(34);
      drawText(ctx, wrapLines(ctx, text, textWidth, 1)[0] ?? "", textX, first + 44 + line * 40, 34, mesa.ink2);
    });
  });
  const height = Math.ceil(tiles.length / 2) * TILE_HEIGHT;
  drawLine(ctx, TILE_TOP + height);
  return height;
}

function drawCheck(ctx: Ctx, cx: number, cy: number) {
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy + 1);
  ctx.lineTo(cx - 4, cy + 11);
  ctx.lineTo(cx + 15, cy - 11);
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = mesa.ink;
  ctx.stroke();
}

function drawWins(ctx: Ctx, share: WeekShare, top: number) {
  drawText(ctx, share.winsTitle, PAD, top, 50, mesa.ink);
  const textX = PAD + 58;
  const maxWidth = WIDTH - PAD - textX;
  let y = top + 72;
  for (const win of share.wins) {
    ctx.font = font(40);
    const lines = wrapLines(ctx, win, maxWidth, WIN_MAX_LINES);
    if (y + (lines.length - 1) * WIN_LINE > WINS_BOTTOM) break;
    drawCheck(ctx, PAD + 18, y - 13);
    lines.forEach((line, i) => drawText(ctx, line, textX, y + i * WIN_LINE, 40, mesa.ink));
    y += lines.length * WIN_LINE + WIN_GAP;
  }
}

/** Espera a fonte local (self-hosted); sem ela, o canvas usa a de reserva e a imagem sai igual. */
async function loadFonts() {
  await Promise.allSettled([document.fonts?.load(font(64))]);
}

/** PNG 1080 × 1350 da semana; rejeita com SHARE_IMAGE_ERROR quando o navegador não desenha. */
export async function renderWeekShareImage(share: WeekShare): Promise<Blob> {
  await loadFonts();
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(SHARE_IMAGE_ERROR);
  ctx.fillStyle = mesa.page;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textBaseline = "alphabetic";
  drawHeader(ctx, share);
  const tilesHeight = drawTiles(ctx, share.tiles);
  drawWins(ctx, share, TILE_TOP + tilesHeight + 86);
  drawText(ctx, share.footer, PAD, FOOTER_BASELINE, 32, mesa.ink2);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(SHARE_IMAGE_ERROR))), "image/png");
  });
}
