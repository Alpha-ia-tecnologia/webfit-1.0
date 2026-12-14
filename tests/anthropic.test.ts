import assert from "node:assert/strict";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODEL, clampLists, claudeEffort, claudeSchema, createClaudeGenerate, type ClaudeClient } from "../server/anthropic";
import { REVIEW_JSON_SCHEMA, TRIAGE_JSON_SCHEMA } from "../server/graph/prompts";
import { CHAT_SPEC, DIET_SPEC, EXAM_SPEC, MEAL_TEXT_SPEC, PHOTO_SPEC } from "../server/graph/structured-specs";
import { AgentError } from "../server/graph/state";
import type { ModelRequest } from "../server/model";
import { SCAN_JSON_SCHEMA } from "../server/pantry";

type Create = ClaudeClient["beta"]["messages"]["create"];
type Params = Parameters<Create>[0];
const request = (extra: Partial<ModelRequest> = {}): ModelRequest => ({
  purpose: "nutricionista",
  instructions: "Regras.",
  history: [],
  parts: [{ type: "text", text: "Oi" }],
  maxOutputTokens: 6000,
  timeoutMs: 10_000,
  ...extra,
});
const textReply = (text: string, stop_reason: Anthropic.Beta.Messages.BetaStopReason = "end_turn") =>
  ({ stop_reason, content: [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text, citations: null }] }) as Awaited<ReturnType<Create>>;
function fake(reply: () => Awaited<ReturnType<Create>> | Promise<never>) {
  const calls: Params[] = [];
  const client: ClaudeClient = {
    beta: {
      messages: {
        create: async (params) => {
          calls.push(params);
          return reply();
        },
      },
    },
  };
  return { calls, generate: createClaudeGenerate({ apiKey: "k" }, client) };
}
const failsWith = (code: string) => (error: unknown) => error instanceof AgentError && error.code === code;

test("Claude: Sonnet 5.5, instruções em system, histórico a partir da pessoa e só o texto da resposta", async () => {
  const { calls, generate } = fake(() => textReply(" Olá! "));
  const text = await generate(
    request({ history: [{ sender: "ai", text: "Bom dia" }, { sender: "user", text: "Comi pão" }, { sender: "ai", text: "Anotado" }] }),
  );
  assert.equal(text, "Olá!");
  const [params] = calls;
  assert.equal(params.model, "claude-sonnet-5-5");
  assert.equal(CLAUDE_MODEL, params.model);
  assert.equal(params.system, "Regras.");
  assert.equal(params.max_tokens, 6000);
  assert.deepEqual(params.messages.map((m) => m.role), ["user", "assistant", "user"]);
  assert.deepEqual(params.output_config, { effort: "low" });
  // Parâmetros que este modelo recusa não podem voltar.
  for (const key of ["temperature", "top_p", "top_k", "thinking", "tool_choice"]) assert.ok(!(key in params), key);
});

test("Claude: foto e PDF vão como arquivo, antes do texto; tipo desconhecido é recusado", async () => {
  const { calls, generate } = fake(() => textReply("ok"));
  await generate(request({ parts: [{ type: "text", text: "Leia" }, { type: "image", dataUrl: "data:image/png;base64,QUJD" }] }));
  await generate(request({ parts: [{ type: "file", filename: "laudo.pdf", dataUrl: "data:application/pdf;base64,QUJD" }] }));
  assert.deepEqual(calls[0].messages[0].content, [
    { type: "image", source: { type: "base64", media_type: "image/png", data: "QUJD" } },
    { type: "text", text: "Leia" },
  ]);
  assert.deepEqual(calls[1].messages[0].content, [
    { type: "document", source: { type: "base64", media_type: "application/pdf", data: "QUJD" } },
  ]);
  await assert.rejects(generate(request({ parts: [{ type: "file", filename: "a.zip", dataUrl: "data:application/zip;base64,QUJD" }] })), failsWith("file"));
});

const UNSUPPORTED = ["maxItems", "pattern", "minimum", "maximum", "minLength", "maxLength", "multipleOf"];
function checkSchema(node: unknown, path = "raiz"): number {
  if (Array.isArray(node)) return node.reduce((sum: number, child, i) => sum + checkSchema(child, `${path}[${i}]`), 0);
  if (typeof node !== "object" || node === null) return 0;
  const schema = node as Record<string, unknown>;
  const isSchema = "type" in schema || "anyOf" in schema || "enum" in schema;
  if (isSchema) for (const key of UNSUPPORTED) assert.ok(!(key in schema), `${path}.${key}`);
  if (schema.type === "object") assert.equal(schema.additionalProperties, false, path);
  const isUnion = Array.isArray(schema.type) || "anyOf" in schema;
  return (isUnion ? 1 : 0) + Object.entries(schema).reduce((sum, [key, child]) => sum + checkSchema(child, `${path}.${key}`), 0);
}

test("Claude: os esquemas do agente só usam o que a API aceita, com no máximo 16 campos de tipo duplo", () => {
  for (const [name, schema] of Object.entries({
    triagem: TRIAGE_JSON_SCHEMA,
    revisao: REVIEW_JSON_SCHEMA,
    chat: CHAT_SPEC.jsonSchema,
    dieta: DIET_SPEC.jsonSchema,
    foto: PHOTO_SPEC.jsonSchema,
    exame: EXAM_SPEC.jsonSchema,
    refeicao: MEAL_TEXT_SPEC.jsonSchema,
    despensa: SCAN_JSON_SCHEMA,
  })) {
    const unions = checkSchema(claudeSchema(schema as Record<string, unknown>), name);
    assert.ok(unions <= 16, `${name}: ${unions}`);
  }
});

test("Claude: JSON no formato pedido; listas maiores que o limite são cortadas, inclusive dentro de um bloco", async () => {
  const jsonSchema = { name: "dieta_v2", schema: DIET_SPEC.jsonSchema };
  const draft = { resumo: { destaques: ["a", "b", "c", "d"] }, refeicoes: [], dicas: [], perguntas: [] };
  const { calls, generate } = fake(() => textReply(JSON.stringify(draft)));
  const parsed = JSON.parse(await generate(request({ jsonSchema }))) as typeof draft;
  assert.deepEqual(parsed.resumo.destaques, ["a", "b", "c"]);
  assert.equal(calls[0].output_config?.format?.type, "json_schema");
  const blocks = clampLists({ blocos: [{ tipo: "lista", titulo: null, ordenada: false, itens: Array(12).fill("x") }] }, CHAT_SPEC.jsonSchema) as {
    blocos: { itens: string[] }[];
  };
  assert.equal(blocks.blocos[0].itens.length, 8);
  await assert.rejects(fake(() => textReply("não é json")).generate(request({ jsonSchema })), failsWith("invalid_output"));
});

test("Claude: recusa, corte, vazio, limite, chave errada, prazo e cancelamento viram erros do app", async () => {
  await assert.rejects(fake(() => textReply("", "refusal")).generate(request()), failsWith("provider"));
  await assert.rejects(fake(() => textReply("meia resp", "max_tokens")).generate(request()), /limite de tamanho/);
  await assert.rejects(fake(() => textReply("")).generate(request()), failsWith("provider"));
  const api = (status: number) => Promise.reject(Anthropic.APIError.generate(status, {}, "x", new Headers()));
  await assert.rejects(fake(() => api(429)).generate(request()), failsWith("provider_limit"));
  await assert.rejects(fake(() => api(401)).generate(request()), failsWith("provider"));
  await assert.rejects(fake(() => Promise.reject(new Anthropic.APIConnectionTimeoutError())).generate(request()), failsWith("timeout"));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(fake(() => Promise.reject(new Anthropic.APIUserAbortError())).generate(request({ signal: controller.signal })), failsWith("aborted"));
});

test("ANTHROPIC_EFFORT: vazio ou desconhecido fica no low", () => {
  assert.equal(claudeEffort(undefined), "low");
  assert.equal(claudeEffort("max"), "low");
  assert.equal(claudeEffort("medium"), "medium");
});
