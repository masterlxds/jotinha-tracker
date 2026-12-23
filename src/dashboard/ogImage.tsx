import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { loadDashboardData } from "./buildDashboardData.js";
import { resolveOgBackgroundFile } from "./christmasSeason.js";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/jpeg";
export const OG_ALT = "Jotinha Tracker — Estatísticas PSN";
const OG_JPEG_QUALITY = 85;
const OG_CACHE_CONTROL =
  "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";

export async function renderOgImage(now: Date = new Date()): Promise<Response> {
  const bgFile = resolveOgBackgroundFile(now);
  const [data, bgBuffer] = await Promise.all([
    loadDashboardData(),
    readFile(path.join(process.cwd(), "assets", bgFile)),
  ]);

  const bgSrc = `data:image/jpeg;base64,${bgBuffer.toString("base64")}`;
  const roundedHours = data.hero.roundedHours;
  const onlineId = data.onlineId;

  const pngResponse = new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          width: OG_SIZE.width,
          height: OG_SIZE.height,
          overflow: "hidden",
          backgroundColor: "#0b0416",
        }}
      >
        <img
          src={bgSrc}
          alt=""
          width={OG_SIZE.width}
          height={OG_SIZE.height}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: OG_SIZE.width,
            height: OG_SIZE.height,
            objectFit: "cover",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: OG_SIZE.width,
            height: OG_SIZE.height,
            backgroundImage:
              "linear-gradient(90deg, rgba(11, 4, 22, 0.90) 0%, rgba(11, 4, 22, 0.70) 44%, rgba(11, 4, 22, 0.14) 68%, rgba(11, 4, 22, 0) 100%)",
          }}
        />
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: 670,
            height: "100%",
            padding: "64px 48px 64px 68px",
            gap: 18,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#22d3ee",
              textShadow: "0 2px 12px rgba(0, 0, 0, 0.75)",
            }}
          >
            JOTINHA TRACKER
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 64,
              fontWeight: 900,
              lineHeight: 1.08,
              color: "#ffffff",
              textShadow: "0 4px 20px rgba(0, 0, 0, 0.8)",
            }}
          >
            <div style={{ display: "flex" }}>Ontem Jotinha</div>
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "baseline",
              }}
            >
              <span style={{ marginRight: 16 }}>jogou</span>
              <span
                style={{
                  color: "#fbbf24",
                  textShadow:
                    "0 4px 22px rgba(251, 191, 36, 0.35), 0 4px 18px rgba(0, 0, 0, 0.8)",
                }}
              >
                {`${roundedHours}h`}
              </span>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              alignSelf: "flex-start",
              fontSize: 20,
              fontWeight: 700,
              color: "#a5f3fc",
              backgroundColor: "rgba(22, 8, 41, 0.82)",
              border: "1.5px solid rgba(34, 211, 238, 0.5)",
              borderRadius: 12,
              padding: "10px 18px",
            }}
          >
            {`PSN • ${onlineId} • Troféus & Platinas`}
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
    }
  );

  const pngBuffer = Buffer.from(await pngResponse.arrayBuffer());
  const jpegBuffer = await sharp(pngBuffer)
    .jpeg({ quality: OG_JPEG_QUALITY, progressive: false, mozjpeg: true })
    .toBuffer();

  return new Response(new Uint8Array(jpegBuffer), {
    status: 200,
    headers: {
      "Content-Type": OG_CONTENT_TYPE,
      "Content-Length": String(jpegBuffer.byteLength),
      "Cache-Control": OG_CACHE_CONTROL,
    },
  });
}
