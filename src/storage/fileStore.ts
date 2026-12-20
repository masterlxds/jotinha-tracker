import fs from "node:fs/promises";
import path from "node:path";
import type { PlatinumCacheFile, PlayerDailySnapshot } from "./types.js";

const DATE_FILE_REGEX = /^(\d{4}-\d{2}-\d{2})\.json$/;

export function sanitizeOnlineIdForPath(onlineId: string): string {
  return onlineId.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export class FileSnapshotStore {
  constructor(private readonly baseDir: string = path.resolve("data/snapshots")) {}

  getPlayerDir(onlineId: string): string {
    return path.join(this.baseDir, sanitizeOnlineIdForPath(onlineId));
  }

  getSnapshotPath(onlineId: string, date: string): string {
    return path.join(this.getPlayerDir(onlineId), `${date}.json`);
  }

  async saveSnapshot(snapshot: PlayerDailySnapshot): Promise<string> {
    const dir = this.getPlayerDir(snapshot.onlineId);
    await fs.mkdir(dir, { recursive: true });
    const filePath = this.getSnapshotPath(snapshot.onlineId, snapshot.date);
    await fs.writeFile(filePath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    return filePath;
  }

  async listSnapshots(onlineId: string): Promise<PlayerDailySnapshot[]> {
    const dir = this.getPlayerDir(onlineId);
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }
      throw error;
    }

    const jsonFiles = entries
      .filter((name) => DATE_FILE_REGEX.test(name))
      .sort((a, b) => a.localeCompare(b));

    const snapshots: PlayerDailySnapshot[] = [];
    for (const file of jsonFiles) {
      const raw = await fs.readFile(path.join(dir, file), "utf8");
      snapshots.push(JSON.parse(raw) as PlayerDailySnapshot);
    }

    return snapshots.sort((a, b) => a.date.localeCompare(b.date));
  }

  async listPlayers(): Promise<string[]> {
    try {
      const entries = await fs.readdir(this.baseDir, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }
      throw error;
    }
  }
}

export async function loadPlatinumCache(
  onlineId: string,
  platinumsDir: string = path.resolve("data/platinums")
): Promise<PlatinumCacheFile | null> {
  const filePath = path.join(platinumsDir, `${sanitizeOnlineIdForPath(onlineId)}.json`);
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as PlatinumCacheFile;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}
