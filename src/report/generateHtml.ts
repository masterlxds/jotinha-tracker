import { formatSeconds } from "../psn/duration.js";
import type {
  PlayerActivityReport,
  PlayerDailySnapshot,
  TrophyCounts,
} from "../storage/types.js";

const PALETTE = [
  "#60a5fa",
  "#34d399",
  "#f472b6",
  "#fbbf24",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#94a3b8",
];

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatTrophyBreakdown(t: TrophyCounts): string {
  const parts: string[] = [];
  if (t.platinum > 0) parts.push(`${t.platinum}P`);
  if (t.gold > 0) parts.push(`${t.gold}O`);
  if (t.silver > 0) parts.push(`${t.silver}Pr`);
  if (t.bronze > 0) parts.push(`${t.bronze}B`);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

function formatCategory(category: string): string {
  switch (category) {
    case "ps5_native_game":
      return "PS5";
    case "ps4_game":
      return "PS4";
    case "pspc_game":
      return "PC";
    default:
      return category;
  }
}

export function generateBaselineHtmlReport(snapshot: PlayerDailySnapshot): string {
  const totalSecondsAllTime = snapshot.games.reduce(
    (sum, g) => sum + g.playDurationSeconds,
    0
  );
  const totalSessionsAllTime = snapshot.games.reduce((sum, g) => sum + g.playCount, 0);
  const topAllTime = [...snapshot.games]
    .sort((a, b) => b.playDurationSeconds - a.playDurationSeconds)
    .slice(0, 25);

  const rows = topAllTime
    .map(
      (g) => `
      <tr>
        <td>${escapeHtml(g.name)}</td>
        <td><span class="badge">${escapeHtml(formatCategory(g.category))}</span></td>
        <td class="num">${escapeHtml(formatSeconds(g.playDurationSeconds))}</td>
        <td class="num">${g.playCount}</td>
        <td class="nowrap muted">${
          g.lastPlayedDateTime ? escapeHtml(g.lastPlayedDateTime.slice(0, 10)) : "—"
        }</td>
      </tr>`
    )
    .join("");

  const trophySummary = snapshot.trophies?.summary;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Relatório PSN — ${escapeHtml(snapshot.onlineId)}</title>
  <style>
    :root {
      --bg: #0f172a;
      --card: #1e293b;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #60a5fa;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1120px; margin: 0 auto; }
    header {
      margin-bottom: 20px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    h1 { margin: 0; font-size: 1.75rem; }
    h2 { margin: 0 0 14px 0; font-size: 1.15rem; }
    .subtitle { color: var(--muted); font-size: 0.95rem; }
    .banner {
      background: rgba(96, 165, 250, 0.12);
      border: 1px solid rgba(96, 165, 250, 0.35);
      border-radius: 12px;
      padding: 14px 18px;
      margin-bottom: 24px;
      color: #dbeafe;
      font-size: 0.94rem;
    }
    .grid-kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
    }
    .kpi-label {
      font-size: 0.82rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .kpi-value { font-size: 1.65rem; font-weight: 700; margin-top: 6px; }
    .kpi-sub { font-size: 0.85rem; color: var(--muted); margin-top: 4px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
    th, td {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
      text-align: left;
    }
    th {
      color: var(--muted);
      font-weight: 600;
      font-size: 0.82rem;
      text-transform: uppercase;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .muted { color: var(--muted); }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
      background: rgba(96, 165, 250, 0.16);
      color: var(--accent);
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>Relatório de Atividade PSN — ${escapeHtml(snapshot.onlineId)}</h1>
        <div class="subtitle">Baseline inicial coletado em ${escapeHtml(snapshot.date)}</div>
      </div>
      <div class="subtitle">Account ID: ${escapeHtml(snapshot.accountId)}</div>
    </header>

    <div class="banner">
      Primeiro snapshot registrado! Os gráficos de atividade diária (horas jogadas, sessões e troféus por dia) serão exibidos automaticamente após a próxima coleta diária às <strong>04:00 BRT</strong>.
    </div>

    <section class="grid-kpis">
      <div class="card">
        <div class="kpi-label">Jogos Registrados</div>
        <div class="kpi-value">${snapshot.totalGames}</div>
        <div class="kpi-sub">${snapshot.trophies ? `${snapshot.trophies.totalTitles} listas de troféus` : "Histórico PSN"}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Tempo Total Acumulado</div>
        <div class="kpi-value">${escapeHtml(formatSeconds(totalSecondsAllTime))}</div>
        <div class="kpi-sub">Soma de todos os títulos</div>
      </div>
      <div class="card">
        <div class="kpi-label">Sessões Acumuladas</div>
        <div class="kpi-value">${totalSessionsAllTime.toLocaleString("pt-BR")}</div>
        <div class="kpi-sub">Total histórico de aberturas</div>
      </div>
      <div class="card">
        <div class="kpi-label">Troféus Totais</div>
        <div class="kpi-value">${trophySummary ? trophySummary.totalEarned.toLocaleString("pt-BR") : "—"}</div>
        <div class="kpi-sub">${
          trophySummary
            ? `Nível ${trophySummary.trophyLevel} (${trophySummary.progress}%) · ${escapeHtml(
                formatTrophyBreakdown(trophySummary.earnedTrophies)
              )}`
            : "Sem dados de troféus"
        }</div>
      </div>
    </section>

    <section class="card">
      <h2>Top 25 Jogos Mais Jogados (Histórico Acumulado)</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Jogo</th>
              <th>Plataforma</th>
              <th class="num">Tempo Acumulado</th>
              <th class="num">Sessões</th>
              <th>Última Vez Jogado</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="5" class="muted">Nenhum jogo encontrado.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  </div>
</body>
</html>
`;
}

export function generateHtmlReport(report: PlayerActivityReport): string {
  const labels = report.days.map((d) => d.date);
  const topTitleIds = report.topGames.slice(0, 7).map((g) => g.titleId);
  const topTitleSet = new Set(topTitleIds);
  const hasOthers = report.topGames.length > 7;

  const hoursDatasets = report.topGames.slice(0, 7).map((game, idx) => ({
    label: game.name,
    backgroundColor: PALETTE[idx % PALETTE.length],
    borderRadius: 4,
    data: report.days.map((day) => {
      const found = day.games.find((g) => g.titleId === game.titleId);
      return found ? Number((found.deltaSeconds / 3600).toFixed(2)) : 0;
    }),
  }));

  if (hasOthers) {
    hoursDatasets.push({
      label: "Outros jogos",
      backgroundColor: PALETTE[7],
      borderRadius: 4,
      data: report.days.map((day) => {
        const otherSeconds = day.games
          .filter((g) => !topTitleSet.has(g.titleId))
          .reduce((sum, g) => sum + g.deltaSeconds, 0);
        return Number((otherSeconds / 3600).toFixed(2));
      }),
    });
  }

  const sessionsData = report.days.map((d) => d.totalDeltaSessions);
  const favoriteGame = report.topGames[0];

  const topGamesRows = report.topGames
    .map(
      (g) => `
      <tr>
        <td>${escapeHtml(g.name)}</td>
        <td><span class="badge">${escapeHtml(formatCategory(g.category))}</span></td>
        <td class="num">${escapeHtml(formatSeconds(g.totalSeconds))}</td>
        <td class="num">${g.totalSessions}</td>
        <td class="num">${g.daysPlayed}</td>
      </tr>`
    )
    .join("");

  const dailyRows = [...report.days]
    .reverse()
    .map((day) => {
      const gamesHtml =
        day.games.length === 0
          ? `<span class="muted">Sem atividade registrada</span>`
          : day.games
              .map(
                (g) =>
                  `<div class="game-pill"><strong>${escapeHtml(g.name)}</strong> · ${escapeHtml(
                    formatSeconds(g.deltaSeconds)
                  )} (${g.deltaSessions} ${g.deltaSessions === 1 ? "sessão" : "sessões"})${
                    g.isNewTitle ? ` <span class="badge badge-new">novo</span>` : ""
                  }</div>`
              )
              .join("");

      const trophiesHtml =
        day.trophyGains.length === 0
          ? `<span class="muted">—</span>`
          : day.trophyGains
              .map(
                (t) =>
                  `<div class="game-pill"><strong>${escapeHtml(t.name)}</strong> · +${
                    t.totalDelta
                  } (${escapeHtml(formatTrophyBreakdown(t.deltaTrophies))}) · ${
                    t.progressBefore
                  }% → ${t.progressAfter}%</div>`
              )
              .join("");

      const gapBadge =
        day.gapDays > 1
          ? ` <span class="badge badge-warn" title="Intervalo desde o snapshot anterior (${escapeHtml(
              day.previousDate
            )})">${day.gapDays}d</span>`
          : "";

      return `
      <tr>
        <td class="nowrap">${escapeHtml(day.date)}${gapBadge}</td>
        <td class="num nowrap">${escapeHtml(formatSeconds(day.totalDeltaSeconds))}</td>
        <td class="num">${day.totalDeltaSessions}</td>
        <td>${gamesHtml}</td>
        <td>${trophiesHtml}</td>
      </tr>`;
    })
    .join("");

  const chartPayload = JSON.stringify({
    labels,
    hoursDatasets,
    sessionsData,
  }).replaceAll("</script>", "<\\/script>");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Relatório PSN — ${escapeHtml(report.onlineId)}</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
  <style>
    :root {
      --bg: #0f172a;
      --card: #1e293b;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #60a5fa;
      --warn: #f59e0b;
      --success: #34d399;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container {
      max-width: 1120px;
      margin: 0 auto;
    }
    header {
      margin-bottom: 24px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    h1 {
      margin: 0;
      font-size: 1.75rem;
    }
    .subtitle {
      color: var(--muted);
      font-size: 0.95rem;
    }
    .grid-kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
    }
    .kpi-label {
      font-size: 0.82rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .kpi-value {
      font-size: 1.65rem;
      font-weight: 700;
      margin-top: 6px;
    }
    .kpi-sub {
      font-size: 0.85rem;
      color: var(--muted);
      margin-top: 4px;
    }
    .charts {
      display: grid;
      grid-template-columns: 1fr;
      gap: 20px;
      margin-bottom: 24px;
    }
    .chart-box {
      position: relative;
      height: 340px;
      width: 100%;
    }
    .chart-box-sm {
      position: relative;
      height: 240px;
      width: 100%;
    }
    h2 {
      margin: 0 0 14px 0;
      font-size: 1.15rem;
    }
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.92rem;
    }
    th, td {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
      text-align: left;
      vertical-align: top;
    }
    th {
      color: var(--muted);
      font-weight: 600;
      font-size: 0.82rem;
      text-transform: uppercase;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .muted { color: var(--muted); }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
      background: rgba(96, 165, 250, 0.16);
      color: var(--accent);
    }
    .badge-new {
      background: rgba(52, 211, 153, 0.16);
      color: var(--success);
    }
    .badge-warn {
      background: rgba(245, 158, 11, 0.18);
      color: var(--warn);
    }
    .game-pill {
      margin-bottom: 4px;
    }
    .section-gap {
      margin-bottom: 24px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>Relatório de Atividade PSN — ${escapeHtml(report.onlineId)}</h1>
        <div class="subtitle">
          Período: ${escapeHtml(report.startDate)} até ${escapeHtml(report.endDate)}
          (baseline: ${escapeHtml(report.baselineDate)})
        </div>
      </div>
      <div class="subtitle">Account ID: ${escapeHtml(report.accountId)}</div>
    </header>

    <section class="grid-kpis">
      <div class="card">
        <div class="kpi-label">Tempo Total Jogado</div>
        <div class="kpi-value">${escapeHtml(formatSeconds(report.totalSeconds))}</div>
        <div class="kpi-sub">Média/dia monitorado: ${escapeHtml(
          formatSeconds(report.averageSecondsPerTrackedDay)
        )}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Sessões Iniciadas</div>
        <div class="kpi-value">${report.totalSessions}</div>
        <div class="kpi-sub">Média/dia ativo: ${escapeHtml(
          formatSeconds(report.averageSecondsPerActiveDay)
        )}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Dias Ativos</div>
        <div class="kpi-value">${report.activeDays} / ${report.totalTrackedDays}</div>
        <div class="kpi-sub">${Math.round(
          (report.activeDays / report.totalTrackedDays) * 100
        )}% dos dias com jogo</div>
      </div>
      <div class="card">
        <div class="kpi-label">Troféus no Período</div>
        <div class="kpi-value">+${report.totalTrophiesCount}</div>
        <div class="kpi-sub">${escapeHtml(formatTrophyBreakdown(report.totalTrophiesEarned))}${
          report.latestTrophySummary
            ? ` · Nível ${report.latestTrophySummary.trophyLevel} (${report.latestTrophySummary.progress}%)`
            : ""
        }</div>
      </div>
      <div class="card">
        <div class="kpi-label">Jogo Mais Jogado</div>
        <div class="kpi-value" style="font-size: 1.2rem;">${
          favoriteGame ? escapeHtml(favoriteGame.name) : "—"
        }</div>
        <div class="kpi-sub">${
          favoriteGame
            ? `${escapeHtml(formatSeconds(favoriteGame.totalSeconds))} · ${
                favoriteGame.totalSessions
              } sessões`
            : "Sem atividade"
        }</div>
      </div>
    </section>

    <section class="charts">
      <div class="card">
        <h2>Horas Jogadas por Dia (por Jogo)</h2>
        <div class="chart-box">
          <canvas id="hoursChart"></canvas>
        </div>
      </div>
      <div class="card">
        <h2>Sessões por Dia</h2>
        <div class="chart-box-sm">
          <canvas id="sessionsChart"></canvas>
        </div>
      </div>
    </section>

    <section class="card section-gap">
      <h2>Jogos no Período</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Jogo</th>
              <th>Plataforma</th>
              <th class="num">Tempo Jogado</th>
              <th class="num">Sessões</th>
              <th class="num">Dias Jogados</th>
            </tr>
          </thead>
          <tbody>
            ${topGamesRows || '<tr><td colspan="5" class="muted">Nenhum jogo jogado no período.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>Detalhamento Dia a Dia</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th class="num">Tempo</th>
              <th class="num">Sessões</th>
              <th>Jogos</th>
              <th>Troféus</th>
            </tr>
          </thead>
          <tbody>
            ${dailyRows}
          </tbody>
        </table>
      </div>
    </section>
  </div>

  <script>
    const payload = ${chartPayload};

    Chart.defaults.color = '#94a3b8';
    Chart.defaults.borderColor = '#334155';

    new Chart(document.getElementById('hoursChart'), {
      type: 'bar',
      data: {
        labels: payload.labels,
        datasets: payload.hoursDatasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true },
          y: {
            stacked: true,
            beginAtZero: true,
            title: { display: true, text: 'Horas' },
          },
        },
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (ctx) => ctx.dataset.label + ': ' + ctx.parsed.y + 'h',
            },
          },
        },
      },
    });

    new Chart(document.getElementById('sessionsChart'), {
      type: 'bar',
      data: {
        labels: payload.labels,
        datasets: [
          {
            label: 'Sessões',
            data: payload.sessionsData,
            backgroundColor: '#34d399',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0 },
            title: { display: true, text: 'Sessões' },
          },
        },
        plugins: {
          legend: { display: false },
        },
      },
    });
  </script>
</body>
</html>
`;
}
