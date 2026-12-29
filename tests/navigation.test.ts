import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DASHBOARD_NAV_ITEMS,
  isNavItemActive,
} from "../src/dashboard/navigation.js";

describe("DASHBOARD_NAV_ITEMS", () => {
  it("define exatamente 4 itens com hrefs únicos e metadados preenchidos", () => {
    assert.equal(DASHBOARD_NAV_ITEMS.length, 4);

    const hrefs = DASHBOARD_NAV_ITEMS.map((item) => item.href);
    assert.deepEqual(hrefs, ["/", "/cofre", "/platinas", "/cemiterio"]);
    assert.equal(new Set(hrefs).size, DASHBOARD_NAV_ITEMS.length);

    for (const item of DASHBOARD_NAV_ITEMS) {
      assert.ok(item.label.trim().length > 0, `label vazio em ${item.href}`);
      assert.ok(item.icon.trim().length > 0, `icon vazio em ${item.href}`);
      assert.ok(item.badgeKey.trim().length > 0, `badgeKey vazio em ${item.href}`);
    }
  });
});

describe("isNavItemActive", () => {
  it("faz match exato para todas as 4 rotas", () => {
    assert.equal(isNavItemActive("/", "/"), true);
    assert.equal(isNavItemActive("/cofre", "/cofre"), true);
    assert.equal(isNavItemActive("/platinas", "/platinas"), true);
    assert.equal(isNavItemActive("/cemiterio", "/cemiterio"), true);
  });

  it("reconhece rotas com trailing slash", () => {
    assert.equal(isNavItemActive("/cofre/", "/cofre"), true);
    assert.equal(isNavItemActive("/platinas/", "/platinas"), true);
    assert.equal(isNavItemActive("/cemiterio/", "/cemiterio"), true);
  });

  it("reconhece subrotas sem ativar a rota raiz", () => {
    assert.equal(isNavItemActive("/platinas/123", "/platinas"), true);
    assert.equal(isNavItemActive("/platinas/123", "/"), false);
  });

  it("não marca rotas distintas como ativas indevidamente", () => {
    assert.equal(isNavItemActive("/", "/cofre"), false);
    assert.equal(isNavItemActive("/", "/platinas"), false);
    assert.equal(isNavItemActive("/", "/cemiterio"), false);
    assert.equal(isNavItemActive("/cofre", "/"), false);
  });
});
