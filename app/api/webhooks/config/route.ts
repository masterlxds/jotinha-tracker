import { getWebhookPublicConfig } from "../../../../src/webhooks/store.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json(getWebhookPublicConfig(), {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
