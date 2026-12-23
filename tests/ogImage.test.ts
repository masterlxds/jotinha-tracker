import { describe, it } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  OG_CONTENT_TYPE,
  OG_SIZE,
  renderOgImage,
} from "../src/dashboard/ogImage.js";

const WHATSAPP_SAFE_MAX_BYTES = 300 * 1024;

describe("renderOgImage", () => {
  it("gera um JPEG 1200x630 abaixo de 300 KB com headers compatíveis com WhatsApp", async () => {
    const response = await renderOgImage();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), OG_CONTENT_TYPE);
    assert.equal(OG_CONTENT_TYPE, "image/jpeg");

    const buffer = Buffer.from(await response.arrayBuffer());
    assert.equal(
      response.headers.get("content-length"),
      String(buffer.byteLength)
    );
    assert.ok(
      response.headers.get("cache-control")?.includes("public"),
      "esperava Cache-Control público"
    );

    assert.ok(
      buffer.byteLength > 0 && buffer.byteLength < WHATSAPP_SAFE_MAX_BYTES,
      `esperava imagem < 300 KB para o WhatsApp, mas recebeu ${buffer.byteLength} bytes`
    );

    const metadata = await sharp(buffer).metadata();
    assert.equal(metadata.format, "jpeg");
    assert.equal(metadata.width, OG_SIZE.width);
    assert.equal(metadata.height, OG_SIZE.height);
  });
});
