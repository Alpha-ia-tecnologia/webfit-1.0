import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeHeaderOptions, sameOptions } from "../src/components/HeaderPortal";

test("cabeçalho sem telas pedindo nada: sino visível, título centrado, sem pílula", () => {
  assert.deepEqual(mergeHeaderOptions({}), {
    hideBell: false,
    hideTitle: false,
    align: "center",
    hasCenter: false,
    title: undefined,
  });
});

test("opções somadas: sino e título somem e alinhamento à esquerda se alguém pedir", () => {
  const merged = mergeHeaderOptions({
    page: { hideTitle: true, hideBell: true },
    pill: { hasCenter: true },
    other: { align: "start", title: "Exames e consultas" },
  });
  assert.equal(merged.hideTitle, true);
  assert.equal(merged.hideBell, true);
  assert.equal(merged.align, "start");
  assert.equal(merged.hasCenter, true);
  assert.equal(merged.title, "Exames e consultas");
});

test("sameOptions evita render quando a tela reenvia as mesmas opções", () => {
  assert.equal(sameOptions(undefined, {}), false);
  assert.equal(sameOptions({ hideBell: false }, {}), true);
  assert.equal(sameOptions({ align: "center" }, {}), true);
  assert.equal(sameOptions({ hideTitle: true }, { hideTitle: true, hideBell: false }), true);
  assert.equal(sameOptions({ hideTitle: true }, {}), false);
  assert.equal(sameOptions({ hasCenter: true }, {}), false);
  assert.equal(sameOptions({ title: "Exames" }, { title: "Ajustes" }), false);
});
