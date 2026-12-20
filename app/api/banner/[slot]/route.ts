import fs from "node:fs/promises";
import { resolveBannerAsset } from "../../../../src/dashboard/bannerAssets.js";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slot: string }> }
): Promise<Response> {
  const { slot } = await context.params;
  const asset = await resolveBannerAsset(slot);
  if (!asset) {
    return new Response("Banner not found", { status: 404 });
  }
  const buffer = await fs.readFile(asset.filePath);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Length": String(buffer.byteLength),
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
