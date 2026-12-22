import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isChristmasSeason } from "../src/dashboard/christmasSeason.js";

describe("isChristmasSeason", () => {
  it("retorna true durante o período natalino (1 a 29 de dezembro em BRT)", () => {
    assert.equal(isChristmasSeason(new Date("2026-12-22T20:00:00-03:00")), true);
    assert.equal(isChristmasSeason(new Date("2026-12-25T12:00:00-03:00")), true);
    assert.equal(isChristmasSeason(new Date("2026-12-29T23:59:59-03:00")), true);
  });

  it("retorna false fora do período natalino (em BRT)", () => {
    assert.equal(isChristmasSeason(new Date("2026-12-30T00:00:00-03:00")), false);
    assert.equal(isChristmasSeason(new Date("2026-11-30T23:59:59-03:00")), false);
    assert.equal(isChristmasSeason(new Date("2027-01-01T00:00:00-03:00")), false);
  });
});
