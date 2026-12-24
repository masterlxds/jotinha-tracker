import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
  isChristmasMessageActive,
  isChristmasSeason,
  resolveOgBackgroundFile,
} from "../src/dashboard/christmasSeason.js";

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

describe("isChristmasMessageActive", () => {
  it("exibe a mensagem somente em 24 e 25/12/2026 (em BRT)", () => {
    const active = (iso: string) => isChristmasMessageActive(new Date(iso));
    assert.equal(active("2026-12-23T23:59:59-03:00"), false);
    assert.equal(active("2026-12-24T00:00:00-03:00"), true);
    assert.equal(active("2026-12-25T23:59:59-03:00"), true);
    assert.equal(active("2026-12-26T00:00:00-03:00"), false);
    assert.equal(active("2027-12-24T12:00:00-03:00"), false);
  });
});

describe("resolveOgBackgroundFile", () => {
  it("usa og-christmas.jpg durante o período natalino e og-default.jpg após/fora dele", () => {
    assert.equal(
      resolveOgBackgroundFile(new Date("2026-12-23T18:00:00-03:00")),
      "og-christmas.jpg"
    );
    assert.equal(
      resolveOgBackgroundFile(new Date("2026-12-29T23:59:59-03:00")),
      "og-christmas.jpg"
    );
    assert.equal(
      resolveOgBackgroundFile(new Date("2026-12-30T00:00:00-03:00")),
      "og-default.jpg"
    );
    assert.equal(
      resolveOgBackgroundFile(new Date("2027-01-01T00:00:00-03:00")),
      "og-default.jpg"
    );
    assert.equal(
      resolveOgBackgroundFile(new Date("2026-11-30T23:59:59-03:00")),
      "og-default.jpg"
    );
  });

  it("garante que ambos os arquivos de banner OG existem em assets/", async () => {
    await assert.doesNotReject(
      fs.access(path.join(process.cwd(), "assets", "og-christmas.jpg"))
    );
    await assert.doesNotReject(
      fs.access(path.join(process.cwd(), "assets", "og-default.jpg"))
    );
  });
});
