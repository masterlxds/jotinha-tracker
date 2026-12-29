import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
  isNewYearMessageActive,
  isNewYearSeason,
} from "../src/dashboard/newYearSeason.js";
import { resolveBannerAsset } from "../src/dashboard/bannerAssets.js";

const SEASON_BOUNDARY_CASES: readonly { iso: string; expected: boolean }[] = [
  { iso: "2026-12-27T23:59:59-03:00", expected: false },
  { iso: "2026-12-28T00:00:00-03:00", expected: true },
  { iso: "2026-12-31T23:59:59-03:00", expected: true },
  { iso: "2027-01-01T00:00:00-03:00", expected: true },
  { iso: "2027-01-03T23:59:59-03:00", expected: true },
  { iso: "2027-01-04T00:00:00-03:00", expected: false },
];

describe("isNewYearSeason", () => {
  it("respeita as fronteiras da temporada de Ano Novo 2027 em BRT (UTC-3)", () => {
    for (const { iso, expected } of SEASON_BOUNDARY_CASES) {
      assert.equal(isNewYearSeason(new Date(iso)), expected, iso);
    }
  });
});

describe("isNewYearMessageActive", () => {
  it("respeita as fronteiras da mensagem de Ano Novo 2027 em BRT (UTC-3)", () => {
    for (const { iso, expected } of SEASON_BOUNDARY_CASES) {
      assert.equal(isNewYearMessageActive(new Date(iso)), expected, iso);
    }
  });
});

describe("banner de Ano Novo", () => {
  it("garante que assets/jota-anonovo.jpg existe e é resolvido para o slot anonovo", async () => {
    await assert.doesNotReject(
      fs.access(path.join(process.cwd(), "assets", "jota-anonovo.jpg"))
    );

    const asset = await resolveBannerAsset("anonovo");
    assert.ok(asset, "esperava que resolveBannerAsset('anonovo') retornasse o asset");
    assert.equal(asset.slot, "anonovo");
    assert.equal(asset.mimeType, "image/jpeg");
    assert.ok(asset.sizeBytes > 0);
  });
});
