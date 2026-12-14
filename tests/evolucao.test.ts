import { test } from "node:test";
import assert from "node:assert/strict";
import { dayLabels } from "../src/components/evolucao/chart-geometry";
import { shiftDate } from "../src/lib/domain";

test("dayLabels: dias da semana em até sete dias e dd/mm a cada sete nos maiores", () => {
  assert.deepEqual(dayLabels(["2026-09-08", "2026-09-09", "2026-09-13"]), ["Ter", "Qua", "Dom"]);
  const dates = Array.from({ length: 28 }, (_, i) => shiftDate("2026-08-18", i));
  const labels = dayLabels(dates);
  assert.equal(labels[27], "14/09");
  assert.equal(labels[20], "07/09");
  assert.equal(labels[26], "");
});
