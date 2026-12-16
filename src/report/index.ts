import fs from "node:fs/promises";
import path from "node:path";
import { FileSnapshotStore, sanitizeOnlineIdForPath } from "../storage/fileStore.js";
import { buildActivityReport } from "./diff.js";
import { generateBaselineHtmlReport, generateHtmlReport } from "./generateHtml.js";

interface CliArgs {
  player?: string;
  from?: string;
  to?: string;
  snapshotsDir?: string;
  out?: string;
  json?: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--player" && argv[i + 1]) {
      args.player = argv[++i];
    } else if (token === "--from" && argv[i + 1]) {
      args.from = argv[++i];
    } else if (token === "--to" && argv[i + 1]) {
      args.to = argv[++i];
    } else if (token === "--snapshots-dir" && argv[i + 1]) {
      args.snapshotsDir = argv[++i];
    } else if (token === "--out" && argv[i + 1]) {
      args.out = argv[++i];
    } else if (token === "--json") {
      args.json = true;
    }
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const store = new FileSnapshotStore(args.snapshotsDir);

  let player = args.player || process.env.PSN_ONLINE_ID;
  if (!player) {
    const players = await store.listPlayers();
    if (players.length === 1) {
      player = players[0];
    } else if (players.length === 0) {
      throw new Error(
        "Nenhum snapshot encontrado em data/snapshots/. Rode `npm run collect` primeiro ou informe `--snapshots-dir`."
      );
    } else {
      throw new Error(
        `Múltiplos players encontrados (${players.join(", ")}). Informe --player <onlineId>.`
      );
    }
  }

  const snapshots = await store.listSnapshots(player);

  if (snapshots.length === 0) {
    throw new Error(
      `Nenhum snapshot encontrado para "${player}". Rode \`npm run collect\` primeiro.`
    );
  }

  if (snapshots.length === 1 && !args.json) {
    const html = generateBaselineHtmlReport(snapshots[0]);
    const safeName = sanitizeOnlineIdForPath(snapshots[0].onlineId);
    const outPath = args.out
      ? path.resolve(args.out)
      : path.resolve("reports", `${safeName}-report.html`);

    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, html, "utf8");

    console.log(
      `[PSN Report] Relatório inicial (baseline de ${snapshots[0].date}) gerado em ${outPath}.`
    );
    return;
  }

  const report = buildActivityReport(snapshots, {
    from: args.from,
    to: args.to,
  });

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const html = generateHtmlReport(report);
  const safeName = sanitizeOnlineIdForPath(report.onlineId);
  const outPath = args.out
    ? path.resolve(args.out)
    : path.resolve("reports", `${safeName}-report.html`);

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, html, "utf8");

  console.log(
    `[PSN Report] Relatório gerado em ${outPath} (${report.totalTrackedDays} dias, ${report.activeDays} ativos, ${report.totalSessions} sessões).`
  );
}

main().catch((error) => {
  console.error("[PSN Report] Erro:", error instanceof Error ? error.message : error);
  process.exit(1);
});
