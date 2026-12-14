/**
 * A conversa por mensagens, na parte que não usa IA: entende o que a pessoa contou, anota na hora o que tem desfazer
 * (água, lembrete), mostra antes o que espera o "sim" (refeição, peso, gosto) e aponta o caminho do que não faz.
 * O que sobra — perguntas de verdade — vai para o agente. Puro: recebe o relógio e devolve o estado novo.
 */
import type { AppState, ChatAsk, ChatAskItem, ChatExpects, ChatMessage, ChatRecord, ChatTurn, HabitItem, Profile } from "../types";
import { CHAT_ASK_ITEMS_MAX, habitSchema } from "../types";
import { isProfileAnalysisRequest } from "./agent-presentation";
import {
  ALLERGY_TEXT,
  askQuestion,
  canGauge,
  confirmAsk,
  dropAsk,
  gaugeView,
  joinNames,
  lastRecord,
  mealTimeTold,
  recordRow,
  undoRecord,
  waterRecord,
  type ChatClock,
  type ChatGauge,
  type MealAsk,
} from "./chat-ask";
import { foodContext, readFoods, type FoodContext, type FoodsRead } from "./chat-foods";
import {
  ALLERGY_RE,
  APPLIED_RE,
  BODY_NUDGE_RE,
  DRUG_CHANGE_RE,
  DRUG_RE,
  DRUG_REMINDER_TEXT,
  DRUG_TEXT,
  GOAL_CHANGE_RE,
  URGENT_TEXT,
  urgentSaid,
} from "./chat-safety";
import {
  ATE_RE,
  clockSaid,
  DENIED_RE,
  DRANK_RE,
  foodList,
  isBareVolume,
  NOTE_RE,
  pastDaySaid,
  plain,
  reminderWhen,
  slotSaid,
  splitClauses,
  splitSlots,
  WATER_CHECK_ML,
  WATER_MAX_ML,
  WATER_RE,
  waterVolume,
  weightSaid,
  withAccents,
} from "./chat-words";
import { isDailyCommentRequest } from "./daily-comment";
import { localDate, localTime, shiftDate } from "./dates";
import { isCalmOn } from "./day";
import { isQuiet, totalsFor } from "./domain";
import { friendlyName } from "./food-search";
import { fmtMl, fmtNumber, fmtRelDate } from "./format";
import { cloneMealItems, defaultMealCategory } from "./meals";
import { AFTERNOON_SNACK, GENERIC_SNACK, MORNING_SNACK } from "./meal-schedule";
import { bodyNumbers, canAdjustGoals, quietLabel } from "./space";

/** Acima disto é um texto, não um recado: vai inteiro para o agente. */
export const LOCAL_MAX_CHARS = 400;
const HABITS_MAX = 100;

export interface ConverseInput {
  /** Id da mensagem da pessoa, para ligar a resposta do agente a ela. */
  id: string;
  text: string;
  isVoice?: boolean;
  /** Há servidor, autorização e conexão para a parte que precisa de IA. */
  canAskAi: boolean;
  clock: ChatClock;
}
export interface ConverseResult {
  state: AppState;
  /** O app já respondeu alguma coisa sozinho. */
  isLocal: boolean;
  /** Sobrou pergunta para o agente. */
  needsAi: boolean;
}

interface Reply {
  text: string;
  turn?: ChatTurn;
}
interface Talk {
  state: AppState;
  replies: Reply[];
  needsAi: boolean;
  canAskAi: boolean;
  /** Refeição e dia ditos numa frase valem para a seguinte ("No almoço comi arroz. Bebi suco."). */
  slot: string | null;
  date: string | null;
}

const YES =
  /^(?:sim|s|isso(?: mesmo| ai)?|foi isso|pode(?: sim| anotar| registrar| salvar)?|anot[ae]|registr[ae]|salva|certo|certinho|correto|exato|ok(?:ay)?|beleza|confirm[ao]|confirmado|(?:ta|esta|tudo) certo|claro|com certeza|aham|uhum|perfeito|e isso)(?:,? (?:por favor|pode anotar|pode|anota|isso|obrigad[oa]|valeu))*$/;
const NO =
  /^(?:nao|n|nada disso|nao (?:e|era|foi) isso|errado|(?:ta|esta) errado|deixa(?: pra la| quieto)?|esquece|cancela|nao (?:anota|anote|precisa|registra|quero))(?:,? (?:obrigad[oa]|por favor|valeu|deixa))*$/;
const UNDO =
  /^(?:desfaz(?:er)?|desfaca|apag(?:a|ue|ar)|cancel(?:a|e|ar)|remov(?:e|a|er)|tira)(?: (?:isso|iss[oa] ai|[oa] ultim[oa](?: registro| anotacao)?|ess[ea](?: registro| anotacao)?|o que (?:voce )?anotou))?(?: por favor)?$/;
const THANKS = /^(?:muito )?(?:obrigad[oa]|obg|valeu|vlw|brigad[oa]|agradec\w+|legal|otimo|show|maravilha|ok|okay|beleza|ta bom|tudo bem|certo|combinado|entendi)(?:,? (?:muito )?(?:obrigad[oa]|valeu|agente))*$/;
const HELLO = /^(?:oi+|ola|bom dia|boa tarde|boa noite|opa|e ai|eai)(?:,? (?:agente|tudo bem|tudo bom|bom dia|boa tarde|boa noite))*\??$/;
const QUESTION =
  /\?|^(?:e )?(?:quant[oa]s?|qual|quais|o que|oq|que|como|posso|devo|deveria|sera que|por ?que|quando|onde|quem|tem (?:problema|como)|e (?:bom|ruim|melhor|normal|verdade)|vale a pena|me (?:explica|diz|conta|sugere|indica|ajuda|fala)|sugere|sugira|preciso)\b/;
const HYPOTHESIS = /\b(?:se eu|caso eu|vou (?:comer|beber|tomar|almocar|jantar|lanchar|pedir)|ia (?:comer|beber)|quero (?:comer|beber|tomar)|queria (?:comer|beber|tomar)|pretendo|gostaria)\b/;
const REMINDER = /\bme (?:lembr\w+|avis\w+)\b|\blembretes?\b|\bnao me deix\w+ esquecer\b/;
const DAILY = /\b(?:todos? (?:os )?(?:santos? )?dias?|sempre|diariamente|toda (?:manha|tarde|noite)|cada dia)\b/;
const DISLIKE = /\b(?:nao (?:gosto|curto|suporto|como|consigo comer)(?: muito)?|odeio|detesto|tenho nojo)\s+(?:de |do |da |dos |das )?(.+)$/;
const REPEAT = /\b(?:o mesmo|a mesma (?:coisa|refeicao)|igual(?:zinho)?|repet\w+)\b/;
const STATUS = /\b(?:falt\w+|rest\w+|ja (?:bebi|comi|tomei|consumi)|bebi|comi|consumi)\b/;
const GAUGES: readonly [RegExp, ChatGauge][] = [
  [/\bproteinas?\b/, "protein"],
  [/\bagua\b|\bbeber\b|\bbebi\b/, "water"],
  [/\bcalorias?\b|\bkcal\b/, "calories"],
];

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Uma mensagem da pessoa: o que o app resolve sozinho já volta feito no estado novo. */
export function converse(state: AppState, input: ConverseInput): ConverseResult {
  const { clock } = input;
  const text = input.text.trim();
  const userMessage: ChatMessage = {
    id: input.id,
    sender: "user",
    text,
    timestamp: clock.now.toISOString(),
    status: "sent",
    ...(input.isVoice ? { turn: { isVoice: true as const } } : {}),
  };
  const said = plain(text);
  const talk: Talk = { state, replies: [], needsAi: false, canAskAi: input.canAskAi, slot: null, date: null };
  const isRequest = isProfileAnalysisRequest(text) || isDailyCommentRequest(text);
  const urgent = isRequest || !state.profile ? null : urgentSaid(said);
  if (urgent) talk.replies.push({ text: URGENT_TEXT[urgent], turn: { go: urgent } });
  else if (isRequest || !state.profile || text.length > LOCAL_MAX_CHARS) talk.needsAi = true;
  else if (!answer(talk, said, text, clock)) read(talk, said, text, clock);

  const isLocal = talk.replies.length > 0;
  if (!isLocal && !input.canAskAi) return { state, isLocal, needsAi: true };
  const replies = merged(inOrder(talk.replies)).map(
    (reply, i): ChatMessage => ({
      id: clock.uid(),
      sender: "ai",
      text: reply.text,
      timestamp: new Date(clock.now.getTime() + i + 1).toISOString(),
      // Sempre com `turn`: é o que separa a resposta do app da do agente.
      turn: reply.turn ?? {},
    }),
  );
  if (talk.needsAi && !input.canAskAi && replies.length)
    replies.push({
      id: clock.uid(),
      sender: "ai",
      text: "O resto eu respondo quando o agente estiver disponível.",
      timestamp: new Date(clock.now.getTime() + replies.length + 1).toISOString(),
      turn: {},
    });
  return {
    state: { ...talk.state, messages: [...talk.state.messages, userMessage, ...replies] },
    isLocal,
    needsAi: talk.needsAi,
  };
}

/** A resposta do agente entra logo depois do que o app já tinha respondido à mesma mensagem. */
export function withAiReply(state: AppState, userMessageId: string, reply: ChatMessage): AppState {
  const { messages } = state;
  const from = messages.findIndex((m) => m.id === userMessageId);
  if (from < 0) return { ...state, messages: [...messages, reply] };
  let at = from + 1;
  while (at < messages.length && messages[at]!.sender === "ai") at++;
  return { ...state, messages: [...messages.slice(0, at), reply, ...messages.slice(at)] };
}

/** O que já foi feito vem antes; o que espera resposta fica por último, perto de quem vai responder. */
const inOrder = (replies: readonly Reply[]): Reply[] => {
  const rank = ({ turn }: Reply) => (turn?.expects ? 2 : turn?.ask ? 1 : 0);
  return [...replies].sort((a, b) => rank(a) - rank(b));
};
const isPlainRecord = ({ turn }: Reply) => Boolean(turn?.records?.length) && !turn?.ask && !turn?.go && !turn?.expects;
/** Registros seguidos viram uma resposta só: "Anotei 400 ml de água. Combinado: água às 17:00." */
function merged(replies: readonly Reply[]): Reply[] {
  return replies.reduce<Reply[]>((list, reply) => {
    const last = list[list.length - 1];
    if (!last || !isPlainRecord(last) || !isPlainRecord(reply)) return [...list, reply];
    const records = [...last.turn!.records!, ...reply.turn!.records!].slice(0, 10);
    return [...list.slice(0, -1), { text: `${last.text} ${reply.text}`, turn: { ...last.turn, ...reply.turn, records } }];
  }, []);
}

const hidesBody = (state: AppState, today: string) => bodyNumbers(state.profile!, today) === "hidden";
const askReply = (state: AppState, ask: ChatAsk, today: string, more?: Pick<ChatTurn, "expects" | "replies">): Reply => ({
  text: askQuestion(ask, today, hidesBody(state, today)),
  turn: { ask, ...more },
});

/* ---------- respostas ao que o agente perguntou ---------- */

const CORRECTED = "Corrigido logo abaixo.";
/** As perguntas abertas na última resposta do app: só vale o "sim" quando o agente não falou de outra coisa depois. */
function pendingAsks(state: AppState): ChatMessage[] {
  const found: ChatMessage[] = [];
  let isFix = false;
  for (let i = state.messages.length - 1; i >= 0; i--) {
    const message = state.messages[i]!;
    if (message.sender === "user") {
      // Uma correção reabre só a pergunta corrigida; as outras da mesma mensagem continuam esperando.
      if (found.length && !isFix) break;
      isFix = false;
      continue;
    }
    if (!message.turn) break;
    isFix ||= message.turn.isFix === true;
    if (message.turn.ask?.status === "open") found.unshift(message);
  }
  return found;
}

/** As respostas do app às últimas mensagens da pessoa (por padrão, só à anterior). */
function lastReplies({ messages }: AppState, turns = 1): ChatMessage[] {
  let at = messages.length;
  for (let left = turns; at > 0 && left > 0; ) if (messages[--at]!.sender === "user") left--;
  return messages.slice(at).filter((m) => m.sender === "ai");
}

/** "Sim", "não", "foram três", "300 ml": resposta curta à pergunta de antes. Devolve se era isso. */
function answer(talk: Talk, said: string, text: string, clock: ChatClock): boolean {
  const { state } = talk;
  const today = localDate(clock.now);
  const asks = pendingAsks(state);
  const reply = said.replace(/[.!]+$/g, "");
  if (UNDO.test(reply) && !asks.length) return undoLast(talk, clock);
  if (asks.length) {
    const latest = asks[asks.length - 1]!;
    const ask = latest.turn!.ask!;
    if (ask.kind === "gosto") {
      if (/\balerg/.test(reply) && !/\b(?:nao|sem)\b/.test(reply)) {
        talk.state = dropAsk(state, latest.id, "Certo, é alergia.");
        talk.replies.push(allergyReply());
        return true;
      }
      if (/^(?:e |eh )?(?:so |apenas )?(?:gosto|preferencia|nao gosto|questao de gosto)\b/.test(reply)) return confirmAll(talk, asks, clock);
    }
    if (YES.test(reply)) {
      // "Sim" não diz se é gosto ou alergia: essa pergunta segue aberta.
      const clear = asks.filter(({ turn }) => turn!.ask!.kind !== "gosto");
      if (clear.length) return confirmAll(talk, clear, clock);
      talk.replies.push({ text: "É só gosto ou é alergia?", turn: { replies: ["É só gosto", "É alergia"] } });
      return true;
    }
    if (NO.test(reply) || UNDO.test(reply)) {
      talk.state = asks.reduce((next, { id }) => dropAsk(next, id), state);
      talk.replies.push({ text: ask.kind === "refeicao" ? "Certo, não anotei. Se quiser, conte de novo." : "Certo, não anotei." });
      return true;
    }
    // Corrigir só vale logo depois da pergunta: mais tarde, "2 ovos" é outra coisa que a pessoa comeu.
    const recent = lastReplies(state, FIX_START.test(reply) ? 2 : 1);
    for (const message of [...asks].reverse()) if (recent.includes(message) && correct(talk, message, reply, text, clock)) return true;
  }
  const expects = lastReplies(state).map(({ turn }) => turn?.expects).filter(Boolean).pop();
  return expects ? fillIn(talk, expects, reply, text, clock, today) : false;
}

/** Alimentos da lista, com os acentos de quem escreveu. */
function foodsIn(list: string, context: FoodContext, text: string): FoodsRead {
  const found = readFoods(list, context);
  return {
    ...found,
    items: found.items.map((item) => (item.said ? { ...item, said: withAccents(item.said, text) } : item)),
    missing: found.missing.map((name) => withAccents(name, text)),
  };
}

function confirmAll(talk: Talk, asks: readonly ChatMessage[], clock: ChatClock): true {
  const next = asks.reduce((state, { id }) => confirmAsk(state, id, clock), talk.state);
  if (next === talk.state) {
    talk.replies.push({ text: "Não consegui anotar. Confira no cartão acima." });
    return true;
  }
  talk.state = next;
  const gauge = next.messages.find((m) => m.id === asks[asks.length - 1]!.id)?.turn?.gauge;
  talk.replies.push({ text: "Anotado.", ...(gauge ? { turn: { gauge } } : {}) });
  return true;
}

function undoLast(talk: Talk, clock: ChatClock): boolean {
  const today = localDate(clock.now);
  const at = lastRecord(talk.state);
  if (!at) {
    talk.replies.push({ text: "Não há nada da conversa para desfazer. No Diário dá para mudar qualquer registro." });
    return true;
  }
  const record = talk.state.messages.find((m) => m.id === at.messageId)!.turn!.records![at.index]!;
  const { label } = recordRow(talk.state, record, today, hidesBody(talk.state, today));
  talk.state = undoRecord(talk.state, at.messageId, at.index, clock.now);
  talk.replies.push({ text: `Desfeito: ${record.kind === "agua" ? `${label} de água` : lower(label)}.` });
  return true;
}

const FIX_START = /^(?:nao|na verdade|alias|opa|corrig\w+|era|eram|foi|foram)\b/;
const REMOVES = /^(?:(?:nao,? )?(?:tir[ae]|remov[ae]|sem|nao (?:teve|tinha|comi|foi)))\s+(.+)$/;
const ADDS = /^(?:(?:mais|e|tambem|faltou|falta|com|coloc\w+|adicion\w+|inclu\w+)\s+)+(?:tambem )?(.+)$/;
const FIXES = /^(?:(?:nao|na verdade|alias|corrig\w+|opa)[, ]+)*(?:(?:foi|foram|era|eram|sao|e|so|comi|bebi|pesei)\s+)*(?:so )?(.+)$/;

/** Correção escrita: a pergunta antiga fecha e a corrigida aparece embaixo, para a pessoa conferir. */
function correct(talk: Talk, message: ChatMessage, said: string, text: string, clock: ChatClock): boolean {
  const ask = message.turn!.ask!;
  const today = localDate(clock.now);
  const replace = (next: ChatAsk): true => {
    talk.state = dropAsk(talk.state, message.id, CORRECTED);
    const { text: question, turn } = askReply(talk.state, next, today);
    talk.replies.push({ text: question, turn: { ...turn, isFix: true } });
    return true;
  };
  const fix = FIXES.exec(said)?.[1] ?? said;
  if (ask.kind === "agua") {
    const ml = isBareVolume(fix) ? waterVolume(fix) : null;
    if (!ml) return false;
    if (ml > WATER_MAX_ML) return replace({ ...ask, ml: WATER_MAX_ML });
    talk.state = dropAsk(talk.state, message.id, CORRECTED);
    return noteWater(talk, ml, ask.date, clock);
  }
  if (ask.kind === "medida") {
    const value = /^(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|quilos?)?$/.exec(fix);
    const weight = value ? weightSaid(`pesei ${value[1]}`) : weightSaid(said);
    return weight ? replace({ ...ask, weight }) : false;
  }
  if (ask.kind !== "refeicao" || QUESTION.test(said) || HYPOTHESIS.test(said)) return false;
  const isFix = FIX_START.test(said);
  if (/\bnao (?:\w+ )?(?:almocei|jantei|lanchei|ceei)\b/.test(said)) return false;
  // "Almocei arroz", "jantar: sopa": relato novo, não correção do anterior.
  if (!isFix && (ATE_RE.test(said) || DRANK_RE.test(said) || WATER_RE.test(said) || NOTE_RE.test(said) || REMINDER.test(said) || /[a-z]:/.test(said))) return false;

  const context = foodContext(talk.state, ask.category, today);
  const same = (a: ChatAskItem, b: ChatAskItem) =>
    a.food.id === b.food.id || lower(friendlyName(a.food.name).label).split(" ")[0] === lower(friendlyName(b.food.name).label).split(" ")[0];
  const removed = REMOVES.exec(said)?.[1];
  if (removed) {
    // "Não comi ovos, era frango": um sai e o outro entra.
    const [out, instead] = removed.split(/,?\s+(?:mas |e sim )?(?:era|eram|foi|foram|comi)\s+/);
    const gone = foodsIn(foodList(out!), context, text).items;
    const kept = ask.items.filter((item) => !gone.some((other) => same(item, other)));
    const items = withItems(kept, instead ? foodsIn(foodList(instead), context, text).items : []);
    if (gone.length && items.length && kept.length < ask.items.length) return replace({ ...ask, items });
  }
  const added = ADDS.exec(said)?.[1];
  if (added) {
    const { items } = foodsIn(foodList(added), context, text);
    if (items.length) return replace({ ...ask, items: withItems(ask.items, items) });
  }
  const slot = slotSaid(said);
  const list = foodList(fix);
  if (slot && !list) {
    const category = resolveSlot(talk.state, slot, ask.time);
    const at = new Date(message.timestamp);
    const told = { date: localDate(at), time: localTime(at) };
    return replace({ ...ask, category, time: mealTimeTold(talk.state.profile!, category, told, ask.date) });
  }
  // "Foram 3": só a quantidade, e só há um alimento na pergunta.
  const only = ask.items.length === 1 ? ask.items[0]! : null;
  if (only && /^\S+(?:\s*(?:g|gramas?|unidades?|fatias?|colheres?|conchas?|copos?))?$/.test(list)) {
    const [item] = readFoods(`${list} de ${only.said ?? friendlyName(only.food.name).label}`, context).items;
    if (item && !item.isGuess) return replace({ ...ask, items: [{ ...item, food: only.food, said: only.said }] });
  }
  const { items, missing } = foodsIn(withoutOldName(list), context, text);
  if (!items.length || missing.length) return false;
  const known = items.filter((item) => ask.items.some((other) => same(item, other)));
  if (known.length === items.length)
    return replace({ ...ask, items: ask.items.map((item) => items.find((other) => same(item, other)) ?? item) });
  if (!isFix) return replace({ ...ask, items: withItems(ask.items, items) });
  return only ? replace({ ...ask, items: withItems([], items), missing: [] }) : false;
}
/** "Arroz integral, não branco": fica o que vale. */
const withoutOldName = (list: string) => list.replace(/,?\s+(?:e nao|nao|em vez de|no lugar d[eoa])\s+.+$/, "");

function withItems(current: readonly ChatAskItem[], more: readonly ChatAskItem[]): ChatAskItem[] {
  const list = current.map((item) => ({ ...item, food: { ...item.food } }));
  for (const item of more) if (!list.some((other) => other.food.id === item.food.id)) list.push(item);
  return list.slice(0, CHAT_ASK_ITEMS_MAX);
}

/** O que faltava dizer: o volume, o prato ou a hora. */
function fillIn(talk: Talk, expects: ChatExpects, said: string, text: string, clock: ChatClock, today: string): boolean {
  if (NO.test(said)) {
    talk.replies.push({ text: "Certo." });
    return true;
  }
  if (expects.kind === "agua") {
    const ml = QUESTION.test(said) || (!isBareVolume(said) && !/^\D{0,20}\d{2,4}$/.test(said)) ? null : waterVolume(said);
    return ml ? noteWater(talk, ml, expects.date, clock) : false;
  }
  if (expects.kind === "lembrete") {
    if (REMINDER.test(said)) return false;
    const bare = /^\d{1,2}(?::\d{2})?$/.test(said) ? `as ${said}` : said;
    const when = expects.isDaily
      ? dailyWhen(bare, talk.state.profile!, today)
      : reminderWhen(bare, { date: today, time: localTime(clock.now) });
    if (!when) return false;
    remind(talk, expects.title, expects.isDaily || DAILY.test(said), when, clock);
    return true;
  }
  if (QUESTION.test(said) || HYPOTHESIS.test(said)) return false;
  const read = foodsIn(foodList(said), foodContext(talk.state, expects.category, today), text);
  if (!read.items.length) return false;
  askMeal(talk, { ...expects, items: read.items, missing: read.missing, water: read.water }, clock);
  return true;
}

/* ---------- o que a pessoa contou ---------- */

function read(talk: Talk, said: string, text: string, clock: ChatClock) {
  const whole = said.replace(/[.!]+$/g, "");
  if (THANKS.test(whole)) return void talk.replies.push({ text: "De nada. Estou por aqui." });
  if (HELLO.test(whole)) return void talk.replies.push({ text: "Oi! O que você comeu ou bebeu?" });
  const isSmallTalk = (clause: string) => THANKS.test(clause) || HELLO.test(clause);
  for (const sentence of splitClauses(text))
    for (const clause of REPEAT.test(sentence) || QUESTION.test(sentence) ? [sentence] : splitSlots(sentence))
      if (!isSmallTalk(clause) && !readClause(talk, clause, text, clock)) talk.needsAi = true;
  if (!talk.replies.length) talk.needsAi = true;
}

const allergyReply = (): Reply => ({
  text: ALLERGY_TEXT,
  turn: { go: "alergias" },
});

/** Uma frase. Devolve false quando ela é para o agente. */
function readClause(talk: Talk, clause: string, text: string, clock: ChatClock): boolean {
  const today = localDate(clock.now);
  const now = localTime(clock.now);
  const { state } = talk;
  const profile = state.profile!;
  const push = (reply: Reply): true => {
    talk.replies.push(reply);
    return true;
  };

  if (DRUG_CHANGE_RE.test(clause)) return push({ text: DRUG_TEXT });
  const isQuestion = QUESTION.test(clause);
  if (!isQuestion && APPLIED_RE.test(clause))
    return push({ text: "A aplicação tem registro próprio, com dose e local.", turn: { go: "aplicacao" } });
  if (REMINDER.test(clause)) return readReminder(talk, clause, text, clock);
  if (!isQuestion && GOAL_CHANGE_RE.test(clause))
    return push(
      canAdjustGoals(profile)
        ? { text: "Meta eu não mudo na conversa. Ajuste aqui, vendo o efeito de cada número.", turn: { go: "metas" } }
        : { text: "Suas metas ficam com quem acompanha você." },
    );
  if (!isQuestion && ALLERGY_RE.test(clause)) return push(allergyReply());
  if (isQuestion) return readStatus(talk, clause, today);
  if (HYPOTHESIS.test(clause)) return false;

  const weight = weightSaid(clause);
  if (weight) {
    const ask: ChatAsk = { kind: "medida", status: "open", date: pastDaySaid(clause, today), time: now, weight };
    return push(askReply(state, ask, today));
  }
  const disliked = DISLIKE.exec(clause)?.[1];
  if (disliked) return readTaste(talk, disliked, text, today, now);
  if (REPEAT.test(clause) && (slotSaid(clause) || /\bontem\b|\bsempre\b/.test(clause))) return repeatMeal(talk, clause, clock);
  return readIntake(talk, clause, text, clock);
}

/** "Quanto falta de proteína?": a barra sai dos registros, sem perguntar à IA. */
function readStatus(talk: Talk, clause: string, today: string): boolean {
  if (!/\bquant[oa]s?\b/.test(clause) || !STATUS.test(clause) || /\b(?:ontem|semana|mes|devo|preciso|deveria)\b/.test(clause)) return false;
  const gauge = GAUGES.find(([pattern]) => pattern.test(clause))?.[1];
  if (!gauge) return false;
  const view = gaugeView(talk.state, gauge, today);
  if (view) {
    talk.replies.push({ text: `${GAUGE_NAME[gauge]}: ${view.label}${view.left ? `, ${view.left}` : ", meta de hoje alcançada"}.`, turn: { gauge } });
    return true;
  }
  // Sem meta para comparar (ou com restrição de líquidos), só o que já foi registrado.
  const totals = totalsFor(talk.state.diary, today);
  if (gauge === "water") {
    talk.replies.push({ text: totals.water ? `Hoje você registrou ${fmtMl(totals.water)} de água.` : "Ainda não há água registrada hoje." });
    return true;
  }
  if (gauge !== "protein" || isCalmOn(talk.state.profile!, today)) return false;
  const protein = Math.round(totals.protein);
  talk.replies.push({ text: protein ? `Hoje você registrou ${fmtNumber(protein)} g de proteína.` : "Ainda não há proteína registrada hoje." });
  return true;
}
const GAUGE_NAME: Record<ChatGauge, string> = { water: "Água", protein: "Proteína", calories: "Calorias" };

/** Só vira pergunta de gosto quando é comida de verdade ("não gosto de academia" é com o agente). */
function readTaste(talk: Talk, disliked: string, text: string, today: string, time: string): boolean {
  const name = disliked.replace(/\b(?:mais|muito|nao|nem um pouco|de jeito nenhum)\b.*$/, "").replace(/[,.\s]+$/, "").trim();
  const parts = name.split(/\s*,\s*|\s+(?:e|nem)\s+(?:de\s+)?/).filter(Boolean);
  const context = { own: talk.state.foods, usual: new Map<string, number>() };
  if (!parts.length || parts.length > 4 || parts.some((part) => !readFoods(part, context).items.length)) return false;
  const food = withAccents(joinNames(parts), text).slice(0, 60);
  talk.replies.push(askReply(talk.state, { kind: "gosto", status: "open", date: today, time, food }, today));
  return true;
}

/* ---------- água e refeição ---------- */

function noteWater(talk: Talk, ml: number, date: string, clock: ChatClock, time = localTime(clock.now)): true {
  const today = localDate(clock.now);
  if (ml > WATER_CHECK_ML) {
    const ask: ChatAsk = { kind: "agua", status: "open", date, time, ml: Math.min(ml, WATER_MAX_ML) };
    talk.replies.push(askReply(talk.state, ask, today));
    return true;
  }
  const done = waterRecord(talk.state, { ml, date, time }, clock);
  if (!done) {
    talk.replies.push({ text: "Não consegui anotar a água. Tente de novo ou use o Diário." });
    return true;
  }
  talk.state = done.state;
  const isToday = date === today;
  talk.replies.push({
    text: `Anotei ${fmtMl(ml)} de água${isToday ? "" : `, ${fmtRelDate(date, today).toLowerCase()}`}.`,
    turn: { records: [done.record], ...(isToday && canGauge(talk.state, "water", today) ? { gauge: "water" as const } : {}) },
  });
  return true;
}

const WATER_REPLIES = ["200 ml", "300 ml", "500 ml"];
const askVolume = (date: string): Reply => ({
  text: "Quantos ml de água?",
  turn: { expects: { kind: "agua", date }, replies: WATER_REPLIES },
});

/** "Lanche" sem período: manhã antes do almoço, tarde depois. */
function resolveSlot(state: AppState, slot: string, time: string): string {
  if (slot !== GENERIC_SNACK) return slot;
  return time < state.profile!.lunchTime ? MORNING_SNACK : AFTERNOON_SNACK;
}
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const LATE: ReadonlySet<string> = new Set([AFTERNOON_SNACK, "Jantar", "Ceia"]);

/** A hora dita no relato ("almocei às 13h"), se ela já passou. */
function timeTold(clause: string, slot: string | null, isToday: boolean, now: string): string | null {
  const clockText = clockSaid(clause);
  if (!clockText) return null;
  const afternoon = !clockText.isExact && clockText.hour < 12 && (slot ? LATE.has(slot) : minutesOf(now) >= (clockText.hour + 12) * 60);
  const hour = clockText.hour + (afternoon ? 12 : 0);
  const time = `${String(hour).padStart(2, "0")}:${String(clockText.minute).padStart(2, "0")}`;
  return !isToday || time <= now ? time : null;
}

function readIntake(talk: Talk, clause: string, text: string, clock: ChatClock): boolean {
  if (DENIED_RE.test(clause)) return false;
  const today = localDate(clock.now);
  const now = localTime(clock.now);
  const said = pastDaySaid(clause, today);
  const date = said !== today || !talk.date ? said : talk.date;
  const ownSlot = slotSaid(clause);
  const told = timeTold(clause, ownSlot, date === today, now);
  const slot = ownSlot ?? (told ? null : talk.slot);
  const category = slot ? resolveSlot(talk.state, slot, told ?? now) : defaultMealCategory(told ?? now, talk.state.profile!);
  const isTold = ATE_RE.test(clause) || DRANK_RE.test(clause) || NOTE_RE.test(clause) || (ownSlot !== null && /:|^(?:n[oa]|meu|minha|de) /.test(clause));
  const list = foodList(clause);

  const isWater = WATER_RE.test(clause) || isBareVolume(list) || isBareVolume(clause);
  const food = foodsIn(isWater && isBareVolume(list) ? "" : list, foodContext(talk.state, category, today), text);
  if (isWater && !food.items.length) {
    if (!isTold && !isBareVolume(clause) && !/^(?:mais )?agua\b/.test(clause)) return false;
    const ml = waterVolume(list) ?? waterVolume(clause);
    if (ml) return noteWater(talk, ml, date, clock, told ?? now);
    talk.replies.push(askVolume(date));
    return true;
  }
  if (ownSlot) talk.slot = ownSlot;
  if (said !== today) talk.date = said;

  if (!food.items.length) {
    if (ATE_RE.test(clause) && food.missing.length && !talk.canAskAi) {
      talk.replies.push({ text: `Não achei ${joinNames(food.missing)} na tabela. Procure pelo nome no Diário.` });
      return true;
    }
    // "Almocei": falta dizer o quê.
    if (list || !ownSlot || !isTold) return false;
    talk.replies.push({
      text: `O que teve ${WHERE[category] ?? `n${/a$/.test(category) ? "a" : "o"} ${lower(category)}`}?`,
      turn: { expects: { kind: "refeicao", category, date, time: told ?? mealTimeTold(talk.state.profile!, category, { date: today, time: now }, date) } },
    });
    return true;
  }
  // Lista solta só é relato com uma quantidade dita e tudo reconhecido: "arroz e feijão" pode ser uma dúvida.
  if (!isTold && (!food.hasAmount || food.missing.length)) return false;
  askMeal(
    talk,
    {
      category,
      date,
      time: told ?? mealTimeTold(talk.state.profile!, category, { date: today, time: now }, date),
      items: food.items,
      missing: food.missing,
      water: food.water,
    },
    clock,
  );
  return true;
}
const WHERE: Record<string, string> = { "Café da manhã": "no café da manhã", Ceia: "na ceia" };

interface MealTold {
  category: string;
  date: string;
  time: string;
  items: ChatAskItem[];
  missing: string[];
  water: number | null;
}
/** A pergunta da refeição; mais comida para a mesma refeição da mensagem entra na mesma pergunta. */
function askMeal(talk: Talk, told: MealTold, clock: ChatClock) {
  const today = localDate(clock.now);
  if (told.water) noteWater(talk, told.water, told.date, clock);
  const index = talk.replies.findIndex(
    ({ turn }) => turn?.ask?.kind === "refeicao" && turn.ask.category === told.category && turn.ask.date === told.date,
  );
  const before = index >= 0 ? (talk.replies[index]!.turn!.ask as MealAsk) : null;
  const ask: MealAsk = {
    kind: "refeicao",
    status: "open",
    category: told.category,
    date: told.date,
    time: before?.time ?? told.time,
    items: withItems(before?.items ?? [], told.items),
    missing: [...(before?.missing ?? []), ...told.missing].slice(0, 6),
  };
  const reply = askReply(talk.state, ask, today);
  if (before) talk.replies[index] = reply;
  else talk.replies.push(reply);
  if (told.water === 0) talk.replies.push({ ...askVolume(told.date), text: "E a água, quantos ml?" });
}

/** "O mesmo café de ontem": o prato vem do Diário e espera o "sim" como qualquer outro. */
function repeatMeal(talk: Talk, clause: string, clock: ChatClock): boolean {
  const today = localDate(clock.now);
  const now = localTime(clock.now);
  const slot = slotSaid(clause.replace(/\bde manha\b|\ba noite\b/g, ""));
  const category = slot ? resolveSlot(talk.state, slot, now) : defaultMealCategory(now, talk.state.profile!);
  const isYesterday = /\bontem\b/.test(clause);
  const meals = talk.state.diary
    .filter((e) => e.type === "refeicao" && e.items?.length && e.categoryTag === category && e.date < today)
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const source = isYesterday ? meals.find((e) => e.date === shiftDate(today, -1)) : meals[0];
  if (!source) {
    talk.replies.push({
      text: `Não achei ${lower(category)} ${isYesterday ? "de ontem" : "anterior"} no Diário. O que você comeu?`,
      turn: { expects: { kind: "refeicao", category, date: today, time: now } },
    });
    return true;
  }
  const ask: MealAsk = {
    kind: "refeicao",
    status: "open",
    category,
    date: today,
    time: mealTimeTold(talk.state.profile!, category, { date: today, time: now }, today),
    items: cloneMealItems(source.items!).slice(0, CHAT_ASK_ITEMS_MAX),
    missing: [],
  };
  talk.replies.push(askReply(talk.state, ask, today));
  return true;
}

/* ---------- lembretes ---------- */

const REMINDER_HOURS = ["10:00", "15:00", "17:00", "20:00"];

function readReminder(talk: Talk, clause: string, text: string, clock: ChatClock): boolean {
  const profile = talk.state.profile!;
  const today = localDate(clock.now);
  if (/^(?:quais|quant[oa]s|como|por ?que|tenho|tem)\b/.test(clause)) return false;
  if (DRUG_RE.test(clause)) {
    talk.replies.push({ text: DRUG_REMINDER_TEXT });
    return true;
  }
  if (BODY_NUDGE_RE.test(clause) && (isCalmOn(profile, today) || /\b(?:jejum|jejuar|pular|nao comer|parar de comer|comer menos)\b/.test(clause))) {
    talk.replies.push({ text: "Esse lembrete eu prefiro não criar. Posso lembrar da água, de uma refeição ou de uma pausa." });
    return true;
  }
  if (WATER_RE.test(clause) && profile.fluidRestriction === "sim") {
    talk.replies.push({ text: "Com restrição de líquidos, quem combina a água é quem acompanha você." });
    return true;
  }
  const isDaily = DAILY.test(clause);
  const when = isDaily ? dailyWhen(clause, profile, today) : reminderWhen(clause, { date: today, time: localTime(clock.now) });
  const title = reminderTitle(clause, when?.said ?? "", text);
  if (when) remind(talk, title, isDaily, when, clock);
  else {
    const hours = REMINDER_HOURS.filter(
      (time) => (isDaily || time > localTime(clock.now)) && !isQuiet(time, profile.quietStart, profile.quietEnd),
    ).slice(0, 3);
    talk.replies.push({
      text: `${title}: a que horas?`,
      turn: { expects: { kind: "lembrete", title, isDaily }, ...(hours.length ? { replies: hours.map((time) => `Às ${Number(time.slice(0, 2))}h`) } : {}) },
    });
  }
  return true;
}

/** Todo dia na hora dita; "às 5" que cairia no silêncio da madrugada é 17h. */
function dailyWhen(clause: string, profile: Profile, today: string): { date: string; time: string; said: string } | null {
  const told = clockSaid(clause);
  if (!told) return null;
  const timeAt = (hour: number) => `${String(hour).padStart(2, "0")}:${String(told.minute).padStart(2, "0")}`;
  const isQuietAt = (time: string) => isQuiet(time, profile.quietStart, profile.quietEnd);
  const later = !told.isExact && told.hour < 12 && isQuietAt(timeAt(told.hour)) && !isQuietAt(timeAt(told.hour + 12));
  return { date: today, time: timeAt(told.hour + (later ? 12 : 0)), said: told.said };
}

/** "me lembra de beber água às 17h" → "Beber água". */
function reminderTitle(clause: string, clockText: string, text: string): string {
  const name = clause
    .replace(clockText, " ")
    .replace(/^.*?\b(?:me (?:lembr\w+|avis\w+)|lembretes?|nao me deix\w+ esquecer)\b/, " ")
    .replace(DAILY, " ")
    .replace(/\b(?:hoje|amanha|depois de amanha|por favor|n[oa] (?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?|da manha|da tarde|da noite)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:para|pra|pro|de|do|da|dos|das|que|eu|o|a)\s+)+/, "")
    .replace(/(?:\s+(?:as|a|de|do|da|para|pra|e|em))+$/, "")
    .replace(/^[\s,.:]+|[\s,.:]+$/g, "");
  return name.length > 1 ? cap(withAccents(name, text)).slice(0, 60) : "Lembrete";
}

function remind(talk: Talk, title: string, isDaily: boolean, when: { date: string; time: string }, clock: ChatClock) {
  const profile = talk.state.profile!;
  const today = localDate(clock.now);
  if (isQuiet(when.time, profile.quietStart, profile.quietEnd)) {
    talk.replies.push({
      text: `Das ${quietLabel(profile)} é o seu horário de silêncio. Que outra hora serve?`,
      turn: { expects: { kind: "lembrete", title, isDaily } },
    });
    return;
  }
  const habit: HabitItem = { id: clock.uid(), title, timeOfDay: when.time, createdDate: today, completedDates: [] };
  const isHabit = isDaily && talk.state.habits.length < HABITS_MAX && habitSchema.safeParse(habit).success;
  const record: ChatRecord = isHabit
    ? { kind: "combinado", id: habit.id, label: `${title}, todo dia às ${when.time}` }
    : { kind: "lembrete", id: habit.id, label: title, date: when.date, time: when.time };
  if (isHabit) talk.state = { ...talk.state, habits: [...talk.state.habits, habit] };
  const day = isHabit ? "todo dia" : fmtRelDate(when.date, today).toLowerCase();
  const isOff = !profile.remindersEnabled;
  talk.replies.push({
    text: `Combinado: ${lower(title)}, ${day} às ${when.time}.${isOff ? " Os lembretes estão desligados: ligue para ele tocar." : ""}`,
    turn: { records: [record], ...(isOff ? { go: "lembretes" as const } : {}) },
  });
}
