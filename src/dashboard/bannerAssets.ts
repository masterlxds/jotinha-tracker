import fs from "node:fs/promises";
import path from "node:path";

export type BannerSlot =
  | "chill"
  | "grind"
  | "marathon"
  | "plat"
  | "flash"
  | "natal"
  | "anonovo";

export interface ResolvedBannerAsset {
  slot: BannerSlot;
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

const SLOT_BASE_NAMES: Record<BannerSlot, string> = {
  chill: "jota-01",
  grind: "jota-02",
  marathon: "jota-03",
  plat: "jota-plat",
  flash: "jota-flash",
  natal: "jota-natal",
  anonovo: "jota-anonovo",
};

const EXTENSION_MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const EXTENSION_PRIORITY = [".jpg", ".jpeg", ".png", ".webp"] as const;

function isBannerSlot(slot: string): slot is BannerSlot {
  return Object.prototype.hasOwnProperty.call(SLOT_BASE_NAMES, slot);
}

export async function resolveBannerAsset(
  slot: string,
  assetsDir: string = path.join(process.cwd(), "assets")
): Promise<ResolvedBannerAsset | null> {
  const normalizedSlot = slot.trim().toLowerCase();
  if (!isBannerSlot(normalizedSlot)) {
    return null;
  }

  const targetBaseName = SLOT_BASE_NAMES[normalizedSlot];

  let entries: string[];
  try {
    entries = await fs.readdir(assetsDir);
  } catch {
    return null;
  }

  const matchingFiles = entries
    .map((entry) => {
      const parsed = path.parse(entry);
      const ext = parsed.ext.toLowerCase();
      return {
        entry,
        baseLower: parsed.name.toLowerCase(),
        ext,
        priority: EXTENSION_PRIORITY.indexOf(ext as (typeof EXTENSION_PRIORITY)[number]),
      };
    })
    .filter((item) => item.baseLower === targetBaseName && item.priority !== -1)
    .sort((a, b) => a.priority - b.priority || a.entry.localeCompare(b.entry));

  for (const candidate of matchingFiles) {
    const filePath = path.join(assetsDir, candidate.entry);
    try {
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        continue;
      }
      const mimeType = EXTENSION_MIME_MAP[candidate.ext];
      return {
        slot: normalizedSlot,
        filePath,
        fileName: candidate.entry,
        mimeType,
        sizeBytes: stat.size,
      };
    } catch {
      continue;
    }
  }

  return null;
}
