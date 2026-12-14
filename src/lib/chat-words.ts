/**
 * As palavras da conversa: como a pessoa diz hora, volume, peso e refeição, e onde uma frase acaba e a outra começa.
 * Módulo folha, só texto: não conhece o estado, a tabela de alimentos nem o DOM. Tudo aqui recebe o texto sem acentos
 * e em minúsculas (`plain`).
 */
import { normalizeText } from "./allergens";
import { shiftDate } from "./dates";
import { AFTERNOON_SNACK, GENERIC_SNACK, MORNING_SNACK } from "./meal-schedule";
import { leadingAmount } from "./meal-text";
import { QUICK_WATER_ML } from "./water-entry";

/** Sem acentos, em minúsculas, com espaços simples e aspas e travessões como espaço. */
export const plain = (text: string): string =>
  normalizeText(text)
    .replace(/\bd['’]\s*agua\b/g, "de agua")
    .replace(/["“”'’*_]/g, "")
    .replace(/\s+[-–—]\s+/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

/** Uma garrafa: a de bolso, a mais comum. */
export const BOTTLE_ML = 500;
/** Acima disto a conversa confere antes de anotar. */
export const WATER_CHECK_ML = 3000;
export const WATER_MAX_ML = 5000;

const ATE = "comi|almocei|jantei|lanchei|ceei|belisquei";
const DRANK = "bebi|tomei";
const NOTE = "anot[ae]|registr[ae]|marque|marca|adicion[ae]|coloqu?[ae]";
/** Verbos que começam um relato novo, mesmo sem pontuação (a fala transcrita vem sem vírgula). */
const TOLD = `(?:eu )?(?:ja |tambem |depois |ai |so )*(?:${ATE}|${DRANK}|pesei)`;
/** Outros começos, que só separam depois de pontuação ou de "e". */
const STARTS = `${TOLD}|(?:${NOTE}) |me (?:lembr|avis)|nao gosto|quant[oa]s?\\b|o que |qual |como |posso |devo |${"obrigad"}`;

const SENTENCE = new RegExp(String.raw`(?:\s*(?:[;!\n]|[.,](?!\d))+\s*(?:e\s+)?|\s+e\s+)(?=(?:${STARTS}))|(?<=\?)\s+|\s*(?:[!\n]|\.(?!\d))+\s+`);
const TOLD_INSIDE = new RegExp(String.raw`\s+(?=${TOLD}\b)`);

/** As frases da mensagem, uma por assunto: "comi dois ovos e bebi 400 ml" são duas. */
export function splitClauses(text: string): string[] {
  return plain(text)
    .split(SENTENCE)
    .flatMap((part) => (part ? part.split(TOLD_INSIDE) : []))
    // "eu já" solto antes do verbo não é frase.
    .reduce<string[]>((clauses, part) => {
      const previous = clauses.at(-1);
      // "não almocei", "quanto já bebi?": o verbo pertence ao que veio antes.
      if (previous !== undefined && (/\b(?:nao|nunca|nem|quase)$/.test(previous) || /^(?:e )?(?:quant[oa]s?|o que|qual|como|por ?que|quando|se)\b[^?]*$/.test(previous)))
        return [...clauses.slice(0, -1), `${previous} ${part}`.trim()];
      if (previous !== undefined && /^(?:hoje|ontem|anteontem|agora|eu|ja|ai|e|depois|de manha|a noite|cedo|,|\s)*$/.test(previous))
        return [...clauses.slice(0, -1), `${previous} ${part}`.trim()];
      return [...clauses, part];
    }, [])
    .map((clause) => clause.replace(/^[\s,.;]+|[\s,.;!]+$/g, ""))
    .filter(Boolean);
}

export const ATE_RE = new RegExp(String.raw`\b(?:${ATE})\b`);
export const DRANK_RE = new RegExp(String.raw`\b(?:${DRANK})\b`);
export const NOTE_RE = new RegExp(String.raw`^(?:pode |por favor |favor )*(?:${NOTE})\b`);
/** "não comi", "ainda não almocei": relato do que não aconteceu. */
export const DENIED_RE = new RegExp(String.raw`\b(?:nao|nunca|nem|quase)\s+(?:\w+\s+)?(?:${ATE}|${DRANK})\b`);

/* ---------- água ---------- */

/** "Água" de beber: a de coco e a tônica são alimentos. */
export const WATER_RE = /\bagua\b(?!\s+(?:de coco|tonica|de cheiro))/;
const NUMBER: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, meia: 0.5, meio: 0.5 };
const num = (text: string): number => NUMBER[text] ?? Number(text.replace(",", "."));
const COUNT = String.raw`(\d+(?:[.,]\d+)?|${Object.keys(NUMBER).join("|")})`;
const CONTAINER = String.raw`(copos?|copinhos?|copaos?|canecas?|garrafas?|garrafinhas?|squeezes?)`;

/** Quanto foi bebido, em ml; null quando o volume não foi dito ("bebi água"). */
export function waterVolume(clause: string): number | null {
  const text = clause.replace(/(\d)\.(\d{3})(?!\d)/g, "$1$2");
  // "dois copos de 300 ml", "uma garrafa de 500".
  const each = new RegExp(String.raw`${COUNT}\s+${CONTAINER}\s+(?:de\s+)?(?:agua\s+)?(?:de\s+)?(\d+(?:[.,]\d+)?)\s*(ml|l|litros?)?(?![a-z])`).exec(text);
  if (each) return Math.round(num(each[1]!) * num(each[3]!) * (/^l/.test(each[4] ?? "") ? 1000 : 1));
  let total = 0;
  for (const part of text.split(/\s+(?:e|mais)\s+(?!mei[oa]\b)|,(?!\d)/)) {
    const said = [...part.matchAll(new RegExp(String.raw`(?<![a-z0-9,.])${COUNT}\s*(?:ml|mililitros?|l|litros?)(?![a-z])`, "g"))][0];
    const amount = said && leadingAmount(part.slice(said.index));
    if (amount?.unit === "ml") {
      total += amount.quantity;
      continue;
    }
    const held = new RegExp(String.raw`(?:${COUNT}\s+)?${CONTAINER}(?![a-z])`).exec(part);
    if (held) {
      const size = /^garraf|^squeeze/.test(held[2]!) ? BOTTLE_ML : QUICK_WATER_ML;
      total += (held[1] ? num(held[1]) : 1) * size;
      continue;
    }
    const bare = /(?<![\d:h])(\d{2,4})(?!\s*(?:h|:|\d|kg|g\b|horas?))/.exec(part);
    if (bare) total += Number(bare[1]);
  }
  return total > 0 ? Math.round(total) : null;
}

/** Só o volume, sem mais nada: "300 ml", "um copo de 200 ml", "2 copos de água". */
export const isBareVolume = (text: string): boolean =>
  waterVolume(text) !== null &&
  new RegExp(String.raw`^(?:foi |foram |mais |so |uns |umas |cerca de )*${COUNT}\s*(?:ml|l|litros?|${CONTAINER})(?:\s+e\s+mei[oa])?(?:\s+(?:de\s+)?(?:agua|\d+\s*ml))*$`).test(text);

/* ---------- peso ---------- */

/** "pesei 81,4", "estou com 81,4 kg", "meu peso hoje é 81"; metas e diferenças ("perdi 2 kg") não são pesagem. */
export function weightSaid(clause: string): number | null {
  if (/\b(?:perdi|ganhei|engordei|emagreci|meta|quero|queria|chegar|ideal|era|falta\w*|mais|menos|comida|de (?:arroz|carne|feijao|frango))\b/.test(clause)) return null;
  const m =
    /\b(?:pesei|pesando|peso|balanca)\b[^\d]{0,30}(\d{2,3}(?:[.,]\d{1,2})?)(?!\d)\s*(?:kg|kgs|quilos?|kilos?)?(?!\s*(?:g|ml|gramas)\b)/.exec(clause) ??
    /\b(?:estou|to|tou) com (\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|kgs|quilos?|kilos?)\b/.exec(clause);
  const value = m ? Number(m[1]!.replace(",", ".")) : NaN;
  return value >= 20 && value <= 350 ? Math.round(value * 10) / 10 : null;
}

/* ---------- hora e dia ---------- */

const HOURS = ["zero", "uma", "duas", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze"];
const HOUR = String.raw`(\d{1,2}|${HOURS.slice(1).join("|")})`;
const PERIOD = String.raw`(?:\s+(?:da|de|a)\s+(manha|tarde|noite|madrugada))`;
const pad = (n: number) => String(n).padStart(2, "0");
const hourOf = (text: string) => (HOURS.includes(text) ? HOURS.indexOf(text) : Number(text));

export interface SaidClock {
  hour: number;
  minute: number;
  /** A pessoa disse "da tarde", "meio-dia" ou a hora em 24: não há o que adivinhar. */
  isExact: boolean;
  /** O trecho que disse a hora, para tirar da frase. */
  said: string;
}
/** A hora dita: "às 17h", "17h30", "às 5 da tarde", "ao meio-dia", "às cinco e meia". */
export function clockSaid(clause: string): SaidClock | null {
  const named = /\b(?:ao?|no|na)?\s*(meio[- ]dia|meia[- ]noite)(?:\s+e\s+(meia))?/.exec(clause);
  if (named)
    return { hour: named[1]!.startsWith("meio") ? 12 : 0, minute: named[2] ? 30 : 0, isExact: true, said: named[0].trim() };
  const found =
    new RegExp(String.raw`\b(?:(?:la )?pelas |as |a |umas |por volta das )?${HOUR}\s*(?:h(?:rs?|s|oras?)?|:)\s*(?:e\s+)?(\d{2}|meia)?(?![\d%])${PERIOD}?`).exec(clause) ??
    new RegExp(String.raw`\b(?:as |a |pelas )?${HOUR}(?:\s+e\s+(meia))?${PERIOD}`).exec(clause) ??
    new RegExp(String.raw`\b(?:as|pelas)\s+${HOUR}(?:\s+e\s+(meia|\d{2}))?(?!\s*(?:ml|l|kg|g|litros?|gramas?)\b)(?![\d,.]\d)()`).exec(clause);
  if (!found) return null;
  let hour = hourOf(found[1]!);
  const minute = found[2] === "meia" ? 30 : Number(found[2] ?? 0);
  const period = found[3];
  if ((period === "tarde" || period === "noite") && hour < 12) hour += 12;
  if (period === "madrugada" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute, isExact: Boolean(period) || hour > 12 || /\d{2}:/.test(found[0]), said: found[0].trim() };
}

/** "daqui a 2 horas", "em 30 minutos", "daqui a meia hora": quantos minutos. */
export function delaySaid(clause: string): { minutes: number; said: string } | null {
  const m = new RegExp(String.raw`\b(?:daqui a|daqui|em|dentro de)\s+${COUNT}\s*(min(?:uto)?s?|h(?:ora)?s?)\b(\s+e\s+meia)?`).exec(clause);
  if (!m) return null;
  const minutes = num(m[1]!) * (m[2]!.startsWith("m") ? 1 : 60) + (m[3] ? 30 : 0);
  return minutes > 0 && minutes <= 48 * 60 ? { minutes: Math.round(minutes), said: m[0] } : null;
}

const WEEKDAYS = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
/** O próximo dia dito: "amanhã", "na sexta"; null quando é hoje ou não foi dito. */
export function nextDaySaid(clause: string, today: string): string | null {
  if (/\bdepois de amanha\b/.test(clause)) return shiftDate(today, 2);
  if (/\bamanha\b/.test(clause)) return shiftDate(today, 1);
  const name = /\b(?:n[oa]|neste|nesta|proxim[oa])\s+(domingo|segunda|terca|quarta|quinta|sexta|sabado)/.exec(clause)?.[1];
  if (!name) return null;
  const ahead = (WEEKDAYS.indexOf(name) - new Date(`${today}T12:00:00`).getDay() + 7) % 7;
  return shiftDate(today, ahead || 7);
}
/** O dia do que já aconteceu: "ontem", "anteontem"; senão hoje. */
export const pastDaySaid = (clause: string, today: string): string =>
  /\banteontem\b|\bantes de ontem\b/.test(clause) ? shiftDate(today, -2) : /\bontem\b/.test(clause) ? shiftDate(today, -1) : today;

/** Quando o lembrete toca; uma hora sem período que já passou vale para mais tarde no mesmo dia, ou para amanhã. */
export function reminderWhen(
  clause: string,
  now: { date: string; time: string },
): { date: string; time: string; said: string } | null {
  const delay = delaySaid(clause);
  if (delay) {
    const at = new Date(`${now.date}T${now.time}:00`);
    at.setMinutes(at.getMinutes() + delay.minutes);
    return {
      date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
      time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
      said: delay.said,
    };
  }
  const clock = clockSaid(clause);
  if (!clock) return null;
  const day = nextDaySaid(clause, now.date);
  const timeAt = (hour: number) => `${pad(hour)}:${pad(clock.minute)}`;
  if (day) return { date: day, time: timeAt(clock.hour), said: clock.said };
  if (timeAt(clock.hour) > now.time) return { date: now.date, time: timeAt(clock.hour), said: clock.said };
  // "às 5" dito à tarde é 17h; com "da manhã" ou em 24 h, é amanhã.
  if (!clock.isExact && clock.hour < 12 && timeAt(clock.hour + 12) > now.time)
    return { date: now.date, time: timeAt(clock.hour + 12), said: clock.said };
  return { date: shiftDate(now.date, 1), time: timeAt(clock.hour), said: clock.said };
}

/* ---------- refeição ---------- */

const SLOT_PATTERNS: readonly [RegExp, string][] = [
  [/\blanche da manha\b/, MORNING_SNACK],
  [/\b(?:lanche|cafe) da tarde\b|\blanchinho da tarde\b/, AFTERNOON_SNACK],
  [/\b(?:cafe da manha|cafe de hoje|desjejum)\b|\bde manha\b|\bhoje cedo\b/, "Café da manhã"],
  [/\balmoc(?:o|ei)\b/, "Almoço"],
  [/\bjant(?:a|ar|ei)\b|\b(?:a|ontem a|de) noite\b/, "Jantar"],
  [/\bcei(?:a|ei)\b/, "Ceia"],
  [/\blanch(?:e|ei|inho)\b/, GENERIC_SNACK],
];
/** A refeição dita; "Lanche" sem período fica para quem conhece a hora. */
export const slotSaid = (clause: string): string | null => SLOT_PATTERNS.find(([re]) => re.test(clause))?.[1] ?? null;

const SLOT_WORDS = String.raw`(?:cafe da manha|cafe da tarde|cafe de hoje|lanche da manha|lanche da tarde|lanchinho da tarde|desjejum|almoco|jantar|janta|ceia|lanchinho|lanche)`;
const SLOT_PHRASE = new RegExp(String.raw`\b(?:(?:n[oa]|d[oa]|pr[oa]|para [oa]|meu|minha|[oa]|de|como)\s+)*${SLOT_WORDS}\b\s*:?`, "g");
const FILLER = new RegExp(
  String.raw`\b(?:hoje(?: cedo)?|ontem|anteontem|antes de ontem|agora(?: ha pouco| pouco)?|ha pouco|de manha|a tarde|de tarde|a noite|de noite|em casa|na rua|no trabalho|no restaurante|por favor|tambem|ja|entao|foi|teve|tinha|eu|ai|so|apenas|mais ou menos|cerca de|aproximadamente|uns|umas|no prato|no meu prato|de novo)\b`,
  "g",
);

/** A frase sem o verbo, a refeição, o dia e as palavras de apoio: sobra a lista de alimentos. */
export function foodList(clause: string): string {
  const clock = clockSaid(clause);
  return (clock && clock.said.length > 2 ? clause.replace(clock.said, " ") : clause)
    .replace(new RegExp(String.raw`^.*?\b(?:${ATE}|${DRANK})\b`), " ")
    .replace(NOTE_RE, " ")
    .replace(SLOT_PHRASE, " ")
    .replace(FILLER, " ")
    .replace(/\bmeia duzia de\b/g, "6")
    .replace(/\buma duzia de\b/g, "12")
    .replace(/\s+/g, " ")
    .replace(/^[\s,:;.]+|[\s,:;.]+$/g, "");
}

const JOIN = /\s*(?:,(?!\d)|;|\+)\s*(?:e\s+)?|\s+e\s+(?!mei[oa]\b)|\s+(?:mais|junto com|acompanhad[oa]s? (?:de|com)|depois)\s+/;
/** Os alimentos da lista, um por trecho ("com" ainda junto: "tapioca com manteiga" pode ser um só). */
export const foodParts = (list: string): string[] =>
  list
    .split(JOIN)
    .map((part) => part.trim())
    .filter(Boolean);

const SINGULAR: readonly [RegExp, string][] = [
  [/(?:oe|ae)s$/, "ao"],
  [/eses$/, "es"],
  [/ais$/, "al"],
  [/eis$/, "el"],
  [/ns$/, "m"],
];
/** "pães franceses" → "pao frances": a busca já cuida do plural em "s". */
export const singularWords = (name: string): string =>
  name
    .split(" ")
    .map((word) => {
      const rule = word.length > 3 ? SINGULAR.find(([re]) => re.test(word)) : undefined;
      return rule ? word.replace(rule[0], rule[1]) : word;
    })
    .join(" ");

/** Uma frase com duas refeições ("almocei arroz e no jantar sopa") vira uma por refeição. */
export function splitSlots(clause: string): string[] {
  const starts = [...clause.matchAll(new RegExp(SLOT_PHRASE.source, "g"))].map((m) => m.index);
  const verbs = [...clause.matchAll(/\b(?:almocei|jantei|lanchei|ceei)\b/g)].map((m) => m.index);
  const marks = [...new Set([...starts, ...verbs])].sort((a, b) => a - b);
  const pieces: string[] = [];
  let from = 0;
  for (const at of marks) {
    const before = clause.slice(from, at);
    if (slotSaid(before) && slotSaid(clause.slice(at)) !== slotSaid(before)) {
      pieces.push(before);
      from = at;
    }
  }
  return [...pieces, clause.slice(from)].map((piece) => piece.replace(/^[\s,]+|[\s,]+$|\s+e\s*$/g, "").trim()).filter(Boolean);
}

/** Devolve os acentos: cada palavra volta como a pessoa a escreveu. */
export function withAccents(phrase: string, original: string): string {
  const written = new Map(
    (original.match(/[\p{L}\d-]+/gu) ?? []).map((word) => [normalizeText(word), word.toLocaleLowerCase("pt-BR")]),
  );
  return phrase.replace(/[a-z\d-]+/g, (word) => written.get(word) ?? word);
}
