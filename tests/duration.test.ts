import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatSeconds, parseIsoDurationToSeconds } from "../src/psn/duration.js";

describe("parseIsoDurationToSeconds", () => {
  it("faz parse de horas, minutos e segundos", () => {
    assert.equal(parseIsoDurationToSeconds("PT228H56M33S"), 228 * 3600 + 56 * 60 + 33);
    assert.equal(parseIsoDurationToSeconds("PT2H15M"), 2 * 3600 + 15 * 60);
    assert.equal(parseIsoDurationToSeconds("PT45M"), 45 * 60);
    assert.equal(parseIsoDurationToSeconds("PT30S"), 30);
    assert.equal(parseIsoDurationToSeconds("P1DT2H3M4S"), 86400 + 7200 + 180 + 4);
  });

  it("retorna 0 para entradas vazias ou inválidas", () => {
    assert.equal(parseIsoDurationToSeconds(""), 0);
    assert.equal(parseIsoDurationToSeconds(null), 0);
    assert.equal(parseIsoDurationToSeconds(undefined), 0);
    assert.equal(parseIsoDurationToSeconds("invalid"), 0);
  });
});

describe("formatSeconds", () => {
  it("formata durações em texto legível", () => {
    assert.equal(formatSeconds(0), "0m");
    assert.equal(formatSeconds(45), "< 1m");
    assert.equal(formatSeconds(2700), "45m");
    assert.equal(formatSeconds(7200), "2h");
    assert.equal(formatSeconds(8100), "2h 15m");
  });
});
