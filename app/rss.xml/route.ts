import { loadDashboardData } from "../../src/dashboard/buildDashboardData.js";
import { generateRssXml } from "../../src/dashboard/generateRss.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveSiteOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(
    /\/+$/,
    ""
  );
  if (configured) {
    return configured;
  }

  const rawHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  const host = rawHost?.split(",")[0]?.trim();
  if (host) {
    const isLocal =
      host.startsWith("localhost") || host.startsWith("127.0.0.1");
    const rawProto = request.headers.get("x-forwarded-proto");
    const proto = rawProto?.split(",")[0]?.trim() || (isLocal ? "http" : "https");
    return `${proto}://${host}`.replace(/\/+$/, "");
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(
      /\/+$/,
      ""
    )}`;
  }

  return "https://jotinha-tracker.vercel.app";
}

export async function GET(request: Request): Promise<Response> {
  const siteOrigin = resolveSiteOrigin(request);
  const data = await loadDashboardData();
  const xml = await generateRssXml(data, siteOrigin);
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=900, stale-while-revalidate=3600",
    },
  });
}
