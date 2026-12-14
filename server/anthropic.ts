import Anthropic from "@anthropic-ai/sdk";
import { transformJSONSchema } from "@anthropic-ai/sdk/lib/transform-json-schema.mjs";
import { AgentError } from "./graph/state";
import type { Generate, ModelPart, ModelRequest } from "./model";

/** Modelo do agente: escolhido para o WebFit (texto, foto e PDF no mesmo modelo). */
export const CLAUDE_MODEL = "claude-sonnet-5-5";
const EFFORTS = ["low", "medium", "high"] as const;
export type ClaudeEffort = (typeof EFFORTS)[number];
/** ANTHROPIC_EFFORT; vazio ou desconhecido fica no "low": respostas rápidas, dentro do prazo do app. */
export const claudeEffort = (value: string | undefined): ClaudeEffort =>
  EFFORTS.find((effort) => effort === value) ?? "low";

export interface ClaudeConfig {
  /** Sem chave, o SDK usa o perfil de `ant auth login` (só para desenvolver neste computador). */
  apiKey?: string;
  model?: string;
  effort?: ClaudeEffort;
}

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Reply = Pick<Anthropic.Beta.Messages.BetaMessage, "content" | "stop_reason">;
/** Só o que usamos do SDK; injetável nos testes. */
export interface ClaudeClient {
  beta: {
    messages: {
      create: (params: Params, options: { signal: AbortSignal; timeout: number }) => Promise<Reply>;
    };
  };
}

type Json = Record<string, unknown>;
type InputBlock = Anthropic.Beta.Messages.BetaContentBlockParam;

const DATA_URL = /^data:([\w/+.-]+);base64,(.+)$/s;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

function inputBlock(part: ModelPart): InputBlock {
  if (part.type === "text") return { type: "text", text: part.text };
  const [, mediaType, data] = DATA_URL.exec(part.dataUrl) ?? [];
  if (part.type === "file" && mediaType === "application/pdf")
    return { type: "document", source: { type: "base64", media_type: mediaType, data } };
  // Um laudo também pode chegar como foto.
  const image = IMAGE_TYPES.find((type) => type === mediaType);
  if (!image) throw new AgentError("file", "Este tipo de arquivo não pode ser analisado.");
  return { type: "image", source: { type: "base64", media_type: image, data } };
}

/** Arquivo antes do texto, como a documentação recomenda para fotos e PDFs. */
const userContent = (parts: ModelPart[]): InputBlock[] =>
  [...parts.filter((p) => p.type !== "text"), ...parts.filter((p) => p.type === "text")].map(inputBlock);

const schemas = new WeakMap<Json, Json>();
/** O que a API não aceita no esquema (maxItems, pattern) vira descrição; convertido uma vez por objeto. */
export function claudeSchema(schema: Json): Json {
  let converted = schemas.get(schema);
  if (!converted) {
    converted = transformJSONSchema(schema as Parameters<typeof transformJSONSchema>[0]) as unknown as Json;
    schemas.set(schema, converted);
  }
  return converted;
}

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A variante de um anyOf é a que tem o mesmo valor fixo ("tipo") do objeto. */
function variantFor(value: unknown, variants: Json[]): Json | undefined {
  if (!isObject(value)) return undefined;
  return variants.find((variant) =>
    Object.entries((variant.properties ?? {}) as Record<string, Json>).some(
      ([key, prop]) => Array.isArray(prop.enum) && prop.enum.length === 1 && prop.enum[0] === value[key],
    ),
  );
}

/** Listas maiores que o pedido são cortadas: a API não garante maxItems, e uma dica a mais não pode derrubar a resposta. */
export function clampLists(value: unknown, schema: Json | undefined): unknown {
  if (!schema) return value;
  if (Array.isArray(schema.anyOf)) return clampLists(value, variantFor(value, schema.anyOf as Json[]));
  if (Array.isArray(value)) {
    const max = typeof schema.maxItems === "number" ? schema.maxItems : value.length;
    return value.slice(0, max).map((item) => clampLists(item, schema.items as Json | undefined));
  }
  if (!isObject(value)) return value;
  const props = (schema.properties ?? {}) as Record<string, Json>;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clampLists(item, props[key])]));
}

function buildParams(request: ModelRequest, config: ClaudeConfig): Params {
  const history = request.history.map((message) => ({
    role: message.sender === "ai" ? ("assistant" as const) : ("user" as const),
    content: message.text,
  }));
  // A conversa enviada precisa começar por uma fala da pessoa.
  const start = history.findIndex((message) => message.role === "user");
  return {
    model: config.model || CLAUDE_MODEL,
    max_tokens: request.maxOutputTokens,
    system: request.instructions,
    messages: [
      ...(start < 0 ? [] : history.slice(start)),
      { role: "user", content: userContent(request.parts) },
    ],
    output_config: {
      effort: config.effort ?? "low",
      ...(request.jsonSchema
        ? { format: { type: "json_schema" as const, schema: claudeSchema(request.jsonSchema.schema) } }
        : {}),
    },
    // Se a checagem de segurança da Anthropic recusar por engano, ela mesma refaz em outro modelo Claude.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  };
}

function readReply(reply: Reply, request: ModelRequest): string {
  if (reply.stop_reason === "refusal")
    throw new AgentError("provider", "O agente não pôde responder a este pedido. Tente escrever de outro jeito.");
  if (reply.stop_reason === "max_tokens")
    throw new AgentError(
      "provider",
      "A resposta ultrapassou o limite de tamanho e foi interrompida. Tente uma pergunta mais específica.",
    );
  const text = reply.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  if (!text)
    throw new AgentError(
      request.jsonSchema ? "invalid_output" : "provider",
      "O agente não retornou uma resposta. Tente reformular sua solicitação.",
    );
  if (!request.jsonSchema) return text;
  try {
    return JSON.stringify(clampLists(JSON.parse(text), request.jsonSchema.schema));
  } catch {
    throw new AgentError(
      "invalid_output",
      "O agente devolveu uma saída fora do formato esperado. Tente novamente.",
    );
  }
}

/** A mensagem original fica em `cause` para diagnóstico; nada dela vai para a tela. */
function claudeError(error: unknown, signal: AbortSignal | undefined, timeout: AbortSignal): AgentError {
  if (error instanceof AgentError) return error;
  const options = { cause: error };
  if (signal?.aborted) return new AgentError("aborted", "Solicitação cancelada.", options);
  if (timeout.aborted || error instanceof Anthropic.APIConnectionTimeoutError)
    return new AgentError("timeout", "O provedor demorou demais para responder. Tente novamente.", options);
  if (error instanceof Anthropic.RateLimitError)
    return new AgentError("provider_limit", "O provedor atingiu o limite de uso. Tente mais tarde.", options);
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError)
    console.error("[agent] Anthropic recusou a credencial: confira ANTHROPIC_API_KEY.");
  else if (error instanceof Anthropic.APIError)
    console.error(`[agent] Anthropic respondeu ${error.status ?? "sem status"}`);
  return new AgentError(
    "provider",
    "Não foi possível obter uma resposta do agente. Confira a configuração e tente novamente.",
    options,
  );
}

/**
 * Função de geração com o Claude (Messages API, SDK oficial). Uma nova tentativa do SDK cobre falhas
 * passageiras; o prazo do nó vale para o total, não para cada tentativa.
 */
export function createClaudeGenerate(
  config: ClaudeConfig,
  client: ClaudeClient = new Anthropic({
    ...(config.apiKey ? { apiKey: config.apiKey } : {}),
    maxRetries: 1,
  }),
): Generate {
  return async (request) => {
    const timeout = AbortSignal.timeout(request.timeoutMs);
    const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
    try {
      const reply = await client.beta.messages.create(buildParams(request, config), {
        signal,
        timeout: request.timeoutMs,
      });
      return readReply(reply, request);
    } catch (error) {
      throw claudeError(error, request.signal, timeout);
    }
  };
}
