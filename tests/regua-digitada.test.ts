/** Primeira entrega da Lia (1/7): altura e peso digitados na régua, com decimais e limites do cadastro. */
import test from "node:test";
import assert from "node:assert/strict";
import {
  formatValue,
  nudgeRuler,
  offsetFromValue,
  readTyped,
  rulerLimits,
  valueFromOffset,
} from "../src/components/anamnese/inputs";
import { RULER_FIELDS } from "../src/data/anamneseOptions";
import { questionnaire } from "../src/data/questionnaire";

const { height, weight, targetWeight, manualCalories, usualWater } = RULER_FIELDS;

test("altura digitada aceita decimais, vírgula ou ponto e metros", () => {
  assert.equal(readTyped("172,5", height).value, 172.5);
  assert.equal(readTyped("172.5", height).value, 172.5);
  assert.equal(readTyped(" 172 cm ", height).value, 172);
  assert.equal(readTyped("1,72", height).value, 172);
  assert.equal(readTyped("1.725", height).value, 172.5);
  assert.equal(readTyped("172,34", height).value, 172.3);
});

test("texto incompleto ou fora do limite não vira valor e explica o limite", () => {
  assert.deepEqual(readTyped("", height), { value: null, message: null });
  assert.equal(readTyped("17", height).value, null);
  assert.equal(readTyped("17", height).message, "Digite um valor entre 100 e 250 cm.");
  assert.equal(readTyped("abc", weight).message, "Digite um valor entre 20 e 350 kg.");
  assert.equal(readTyped("17,2,5", height).value, null);
  assert.equal(readTyped("-70", weight).value, null);
});

test("quem digita pode usar todo o limite do cadastro, mesmo fora do desenho da régua", () => {
  assert.equal(readTyped("225,4", weight).value, 225.4);
  assert.equal(readTyped("104", height).value, 104);
  for (const key of ["weight", "height"] as const) {
    const field = questionnaire.flatMap((s) => s.fields).find((f) => f.key === key)!;
    assert.deepEqual(rulerLimits(RULER_FIELDS[key]), { min: field.min, max: field.max }, key);
  }
  for (const [key, cfg] of Object.entries(RULER_FIELDS)) {
    const field = questionnaire.flatMap((s) => s.fields).find((f) => f.key === key);
    const { min, max } = rulerLimits(cfg);
    if (field?.min !== undefined) assert.ok(min >= field.min, `${key} mínimo`);
    if (field?.max !== undefined) assert.ok(max <= field.max, `${key} máximo`);
  }
});

test("calorias e água digitadas com ponto de milhar", () => {
  assert.equal(readTyped("1.800", manualCalories).value, 1800);
  assert.equal(readTyped("1800", manualCalories).value, 1800);
  assert.equal(readTyped("2.350", usualWater).value, 2350);
});

test("− e + partem do valor digitado, sem arredondar para o traço da régua", () => {
  assert.equal(nudgeRuler(172.5, 1, height), 173.5);
  assert.equal(nudgeRuler(225.4, 0.5, weight), 225.9);
  assert.equal(nudgeRuler(250, 1, height), 250);
  assert.equal(nudgeRuler(70, -0.5, targetWeight), 69.5);
});

test("arrastar a altura para em meio centímetro e devolve o mesmo valor", () => {
  for (const value of [172, 172.5]) assert.equal(valueFromOffset(offsetFromValue(value, height), height), value);
});

test("o número mostrado na régua pode ser lido de volta quando a pessoa edita", () => {
  assert.equal(readTyped(formatValue(172, height.decimals), height).value, 172);
  assert.equal(readTyped(formatValue(172.5, height.decimals), height).value, 172.5);
  assert.equal(readTyped(formatValue(1800, manualCalories.decimals), manualCalories).value, 1800);
});
