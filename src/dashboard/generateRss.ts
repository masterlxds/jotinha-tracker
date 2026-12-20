import {
  resolveBannerAsset,
  type ResolvedBannerAsset,
} from "./bannerAssets.js";
import {
  formatDurationPt,
  type DashboardData,
  type DashboardDay,
  type MoodKey,
} from "./buildDashboardData.js";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeCdata(html: string): string {
  return html.replaceAll("]]>", "]]]]><![CDATA[>");
}

function toRfc822Date(isoOrDate: string): string {
  const parsed = isoOrDate.includes("T")
    ? new Date(isoOrDate)
    : new Date(`${isoOrDate}T07:17:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toUTCString();
  }
  return parsed.toUTCString();
}

function buildItemTitle(day: DashboardDay): string {
  if (day.hasPlatinum && day.platinumGames.length > 0) {
    const first = day.platinumGames[0];
    const platTag = first.platinumNumber ? ` #${first.platinumNumber}` : "";
    return `🏆 PLATINA${platTag}! Ontem Jotinha jogou ${day.roundedHours} h e platinou ${first.name}!`;
  }
  return `Ontem Jotinha jogou ${day.roundedHours} h — ${day.moodLabel}`;
}

function buildItemDescription(day: DashboardDay): string {
  if (day.totalDeltaSeconds <= 0 && !day.hasPlatinum) {
    return `${day.fullLabel}: Sem sessões registradas neste dia (${day.moodLabel}).`;
  }
  const gamesList = day.games
    .map((g) => `${g.name} (${formatDurationPt(g.deltaSeconds)})`)
    .join(", ");
  const parts = [
    `${day.fullLabel}: ${formatDurationPt(day.totalDeltaSeconds)} jogados`,
    day.moodLabel,
  ];
  if (gamesList) {
    parts.push(`Jogos: ${gamesList}`);
  }
  const totalTrophies =
    day.deltaTrophies.platinum +
    day.deltaTrophies.gold +
    day.deltaTrophies.silver +
    day.deltaTrophies.bronze;
  if (totalTrophies > 0) {
    parts.push(
      `Troféus: ${day.deltaTrophies.platinum}P / ${day.deltaTrophies.gold}O / ${day.deltaTrophies.silver}Pr / ${day.deltaTrophies.bronze}B`
    );
  }
  return parts.join(" · ");
}

function buildItemContentHtml(day: DashboardDay, origin: string): string {
  const bannerUrl = `${origin}/api/banner/${day.mood}`;
  const blocks: string[] = [];

  blocks.push(
    `<p><img src="${escapeXml(bannerUrl)}" alt="${escapeXml(
      day.moodLabel
    )}" style="max-width:100%;height:auto;border-radius:10px;" /></p>`
  );

  blocks.push(
    `<p><strong>Ontem Jotinha jogou ${day.roundedHours} h</strong> (${escapeXml(
      formatDurationPt(day.totalDeltaSeconds)
    )}) — ${escapeXml(day.moodLabel)} · ${escapeXml(day.fullLabel)}</p>`
  );

  if (day.hasPlatinum && day.platinumGames.length > 0) {
    const platItems = day.platinumGames
      .map((p) => {
        const num = p.platinumNumber ? ` #${p.platinumNumber}` : "";
        return `<li>🏆 <strong>Platina${num}:</strong> ${escapeXml(
          p.name
        )} (${escapeXml(p.platform)})</li>`;
      })
      .join("");
    blocks.push(`<ul>${platItems}</ul>`);
  }

  if (day.games.length > 0) {
    const gameRows = day.games
      .map((g) => {
        const iconHtml = g.imageUrl
          ? `<img src="${escapeXml(g.imageUrl)}" alt="${escapeXml(
              g.name
            )}" width="24" height="24" style="vertical-align:middle;margin-right:8px;border-radius:4px;" />`
          : "";
        return `<li>${iconHtml}<strong>${escapeXml(g.name)}</strong> (${escapeXml(
          g.platformLabel
        )}) — ${escapeXml(formatDurationPt(g.deltaSeconds))}</li>`;
      })
      .join("");
    blocks.push(`<h3>Jogos do dia</h3><ul>${gameRows}</ul>`);
  } else {
    blocks.push(`<p>Sem sessões registradas neste dia.</p>`);
  }

  const totalTrophies =
    day.deltaTrophies.platinum +
    day.deltaTrophies.gold +
    day.deltaTrophies.silver +
    day.deltaTrophies.bronze;

  if (totalTrophies > 0) {
    blocks.push(
      `<p><strong>Troféus conquistados:</strong> 🏆 ${day.deltaTrophies.platinum} Platina · 🥇 ${day.deltaTrophies.gold} Ouro · 🥈 ${day.deltaTrophies.silver} Prata · 🥉 ${day.deltaTrophies.bronze} Bronze</p>`
    );
  }

  return blocks.join("\n");
}

export async function generateRssXml(
  data: DashboardData,
  siteOrigin: string
): Promise<string> {
  const origin = siteOrigin.trim().replace(/\/+$/, "");
  const items = data.allTrackedDaysDesc.slice(0, 60);

  const bannerCache = new Map<MoodKey, ResolvedBannerAsset | null>();
  const getBanner = async (mood: MoodKey): Promise<ResolvedBannerAsset | null> => {
    if (!bannerCache.has(mood)) {
      bannerCache.set(mood, await resolveBannerAsset(mood));
    }
    return bannerCache.get(mood) ?? null;
  };

  const renderedItems: string[] = [];

  for (const day of items) {
    const asset = await getBanner(day.mood);
    const title = buildItemTitle(day);
    const description = buildItemDescription(day);
    const contentHtml = buildItemContentHtml(day, origin);
    const guid = `jotinha-tracker:${data.onlineId}:${day.date}`;
    const itemLink = `${origin}/?date=${encodeURIComponent(day.date)}`;
    const pubDate = toRfc822Date(day.capturedAt ?? day.date);
    const enclosureUrl = `${origin}/api/banner/${day.mood}`;
    const enclosureLength = asset?.sizeBytes ?? 0;
    const enclosureType = asset?.mimeType ?? "image/jpeg";

    renderedItems.push(
      [
        "    <item>",
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(itemLink)}</link>`,
        `      <guid isPermaLink="false">${escapeXml(guid)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <description>${escapeXml(description)}</description>`,
        `      <enclosure url="${escapeXml(
          enclosureUrl
        )}" length="${enclosureLength}" type="${escapeXml(enclosureType)}" />`,
        `      <content:encoded><![CDATA[${escapeCdata(
          contentHtml
        )}]]></content:encoded>`,
        "    </item>",
      ].join("\n")
    );
  }

  const lastBuildDate = toRfc822Date(
    data.latestCapturedAt || new Date().toISOString()
  );

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    "  <channel>",
    `    <title>${escapeXml(`Jotinha Tracker — ${data.onlineId}`)}</title>`,
    `    <link>${escapeXml(`${origin}/`)}</link>`,
    `    <atom:link href="${escapeXml(
      `${origin}/rss.xml`
    )}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml(
      `Boletim diário de horas jogadas e troféus PSN de ${data.onlineId}.`
    )}</description>`,
    "    <language>pt-BR</language>",
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    ...renderedItems,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
