import { test } from "node:test";
import assert from "node:assert/strict";
import { artSpots, cupLevel, plateTurn, sliceArcs, tableAt } from "../src/lib/plate";

test("a mesa acompanha a hora do dia", () => {
  assert.equal(tableAt("07:00"), "manha");
  assert.equal(tableAt("12:00"), "tarde");
  assert.equal(tableAt("18:00"), "noite");
  assert.equal(tableAt("02:00"), "noite");
});

test("geometria: lugares iguais, girados só o bastante para o copo não cobrir uma refeição", () => {
  assert.equal(sliceArcs(0).length, 0);
  const arcs = sliceArcs(5);
  assert.equal(arcs.length, 5);
  assert.equal(arcs[0]!.middle, plateTurn(5));
  assert.equal(arcs[1]!.middle - arcs[0]!.middle, 72);
  assert.ok(arcs.every((slice) => slice.sweep > 60 && slice.sweep < 72));
  // O primeiro lugar continua no alto do prato, qualquer que seja o número de refeições.
  for (const count of [3, 4, 5, 6]) assert.ok(Math.abs(plateTurn(count)) <= 360 / count / 2);
  assert.equal(plateTurn(1), 0);
});

test("alimentos de um lugar: centrados no meio dele e dentro do prato", () => {
  const [only] = artSpots(0, 1);
  assert.equal(only!.left, 50);
  const three = artSpots(90, 3);
  assert.equal(three.length, 3);
  assert.ok(Math.abs(three[1]!.top - 50) < 1e-9);
  assert.ok(three.every(({ left, top }) => left > 0 && left < 100 && top > 0 && top < 100));
});

test("copo: vazio, pela metade e cheio; sem meta, uma água discreta", () => {
  assert.equal(cupLevel(0, 2000), 0);
  assert.equal(cupLevel(500, 2000), 0.5);
  assert.equal(cupLevel(3000, 2000), 1);
  assert.ok(cupLevel(200, null) > 0.5 && cupLevel(200, null) < 1);
});
