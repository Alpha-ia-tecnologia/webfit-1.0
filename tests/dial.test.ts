import assert from "node:assert/strict";
import { test } from "node:test";
import { DIAL, dialAngle, dialArc, dialPoint, dialTurn, dialValue, dialWindow } from "../src/lib/dial";

const bounds = { min: 67, max: 77, step: 0.1 };
const offset = (value: number) => {
  const p = dialPoint(dialAngle(value, bounds));
  return [p.x - DIAL.center, p.y - DIAL.center] as const;
};
/** O valor quando o dedo, saindo de `from`, chega ao ponto. */
const under = (dx: number, dy: number, from: number) => dialValue(dialTurn(dx, dy, dialAngle(from, bounds)), bounds);

test("o anel devolve o valor do ponto tocado, em passos de 0,1", () => {
  for (const value of [67, 69.3, 72.4, 76.9, 77]) assert.equal(under(...offset(value), value), value);
  assert.equal(dialAngle(67, bounds), 0);
  assert.equal(dialArc(0), "");
  assert.match(dialArc(dialAngle(76, bounds)), /0 1 1/, "mais de meia volta usa o arco maior");
});

test("passar do alto para na ponta, sem saltar para o outro lado", () => {
  assert.equal(under(-20, -110, 67.2), 67);
  assert.equal(under(20, -110, 76.8), 77);
});

test("a alça acompanha o dedo mesmo entre dois passos; o valor fica no mais próximo", () => {
  const portions = { min: 0.5, max: 2, step: 0.5 };
  const start = dialAngle(1, portions);
  const half = dialAngle(1.2, portions);
  const p = dialPoint(half);
  const held = dialTurn(p.x - DIAL.center, p.y - DIAL.center, start);
  assert.ok(Math.abs(held - half) < 0.001, "a alça fica onde o dedo está");
  assert.equal(dialValue(held, portions), 1);
  assert.equal(dialValue(dialAngle(1.3, portions), portions), 1.5);
});

test("a janela fica em volta do valor e dentro dos limites", () => {
  assert.deepEqual(dialWindow(72.4, 5, { min: 20, max: 350 }), { min: 67, max: 77 });
  assert.deepEqual(dialWindow(21, 5, { min: 20, max: 350 }), { min: 20, max: 30 });
  assert.deepEqual(dialWindow(349, 5, { min: 20, max: 350 }), { min: 340, max: 350 });
});
