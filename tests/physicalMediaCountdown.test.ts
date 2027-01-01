import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PHYSICAL_MEDIA_END_ISO,
  PHYSICAL_MEDIA_START_ISO,
  computePhysicalMediaCountdown,
  formatProgressPt,
  padCountdownUnit,
} from "../src/dashboard/physicalMediaCountdown.js";

describe("computePhysicalMediaCountdown", () => {
  it("calcula exatamente 365 dias no início de 2027 (00:00 BRT)", () => {
    const result = computePhysicalMediaCountdown(
      new Date(PHYSICAL_MEDIA_START_ISO)
    );
    assert.equal(result.days, 365);
    assert.equal(result.hours, 0);
    assert.equal(result.minutes, 0);
    assert.equal(result.seconds, 0);
    assert.equal(result.progressPct, 0);
    assert.equal(result.progressLabel, "0,0%");
    assert.equal(result.isFinished, false);
  });

  it("decompõe dias, horas, minutos e segundos corretamente", () => {
    const target = Date.parse(PHYSICAL_MEDIA_END_ISO);
    const remaining =
      (10 * 86400 + 5 * 3600 + 23 * 60 + 47) * 1000;
    const result = computePhysicalMediaCountdown(target - remaining);
    assert.equal(result.days, 10);
    assert.equal(result.hours, 5);
    assert.equal(result.minutes, 23);
    assert.equal(result.seconds, 47);
    assert.equal(result.isFinished, false);
    assert.ok(result.progressPct > 97 && result.progressPct < 98);
  });

  it("zera e marca como finalizado exatamente em 01/01/2028 00:00 BRT", () => {
    const result = computePhysicalMediaCountdown(
      new Date(PHYSICAL_MEDIA_END_ISO)
    );
    assert.equal(result.days, 0);
    assert.equal(result.hours, 0);
    assert.equal(result.minutes, 0);
    assert.equal(result.seconds, 0);
    assert.equal(result.totalRemainingMs, 0);
    assert.equal(result.progressPct, 100);
    assert.equal(result.progressLabel, "100,0%");
    assert.equal(result.isFinished, true);
  });

  it("mantém valores zerados e progresso em 100% após 01/01/2028", () => {
    const result = computePhysicalMediaCountdown(
      new Date("2028-06-15T12:00:00-03:00")
    );
    assert.equal(result.days, 0);
    assert.equal(result.hours, 0);
    assert.equal(result.minutes, 0);
    assert.equal(result.seconds, 0);
    assert.equal(result.totalRemainingMs, 0);
    assert.equal(result.progressPct, 100);
    assert.equal(result.isFinished, true);
  });

  it("limita o progresso a 0% antes de 2027", () => {
    const result = computePhysicalMediaCountdown(
      new Date("2026-12-31T12:00:00-03:00")
    );
    assert.equal(result.days, 365);
    assert.equal(result.hours, 12);
    assert.equal(result.progressPct, 0);
    assert.equal(result.progressLabel, "0,0%");
    assert.equal(result.isFinished, false);
  });

  it("formata unidades e progresso corretamente", () => {
    assert.equal(padCountdownUnit(0), "00");
    assert.equal(padCountdownUnit(7), "07");
    assert.equal(padCountdownUnit(364), "364");
    assert.equal(formatProgressPt(0), "0,0%");
    assert.equal(formatProgressPt(42.34), "42,3%");
    assert.equal(formatProgressPt(150), "100,0%");
  });
});
