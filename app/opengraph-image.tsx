import {
  OG_ALT,
  OG_SIZE,
  renderOgImage,
} from "../src/dashboard/ogImage.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/jpeg";

export default async function Image() {
  return renderOgImage();
}
