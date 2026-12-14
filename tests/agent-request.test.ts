import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTEXT_MAX_CHARS, CONTEXT_MAX_DEPTH, requestSchema, withinJsonLimits } from "../server/agent";

const nested = (depth: number): unknown => {
  let value: unknown = [];
  for (let i = 0; i < depth; i++) value = [value];
  return value;
};
const request = (context: Record<string, unknown>) => ({
  mode: "chat",
  text: "Oi",
  consent: true,
  context,
  history: [],
});

test("contexto aninhado aos milhares de níveis é recusado sem exceção (não derruba o servidor)", () => {
  const deep = request({ a: nested(200_000) });
  // Antes, JSON.stringify lançava RangeError dentro da validação, fora de qualquer try.
  assert.throws(() => JSON.stringify(deep));
  let result: ReturnType<typeof requestSchema.safeParse> | undefined;
  assert.doesNotThrow(() => {
    result = requestSchema.safeParse(deep);
  });
  assert.equal(result?.success, false);
});

test("limites do contexto: profundidade, tamanho e quantidade de valores", () => {
  assert.equal(withinJsonLimits({ a: nested(CONTEXT_MAX_DEPTH - 2) }), true);
  assert.equal(withinJsonLimits({ a: nested(CONTEXT_MAX_DEPTH) }), false);
  assert.equal(withinJsonLimits({ texto: "x".repeat(CONTEXT_MAX_CHARS) }), false);
  assert.equal(withinJsonLimits({ texto: "x".repeat(CONTEXT_MAX_CHARS - 20) }), true);
  // Muitos valores pequenos: sai pela contagem, sem montar o texto inteiro.
  assert.equal(withinJsonLimits({ lista: new Array(CONTEXT_MAX_CHARS).fill(0) }), false);
});

test("contexto comum do app continua aceito", () => {
  const ok = requestSchema.safeParse(
    request({ perfil: { idade: 34, metas: { agua: 2000 } }, hoje: [{ refeicao: "almoço", itens: ["arroz"] }] }),
  );
  assert.equal(ok.success, true);
});
