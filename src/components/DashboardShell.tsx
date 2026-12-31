"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { RssPreviewItem } from "../dashboard/dashboardShared.js";
import {
  DASHBOARD_NAV_ITEMS,
  isNavItemActive,
  type DashboardNavBadgeKey,
} from "../dashboard/navigation.js";
import BuyMeACoffeeButton from "./BuyMeACoffeeButton.js";
import ChristmasModal from "./ChristmasModal.js";
import FireworksCanvas from "./FireworksCanvas.js";
import NewYearModal from "./NewYearModal.js";
import SnowfallOverlay from "./SnowfallOverlay.js";
import WebhookModal from "./WebhookModal.js";
import { formatIntPt } from "./dashboardUi.js";

const CHRISTMAS_BULB_CLASSES = [
  "b-red",
  "b-gold",
  "b-cyan",
  "b-pink",
  "b-grn",
] as const;

const NEW_YEAR_SEEN_KEY = "jotinha-newyear-2027-seen";

export default function DashboardShell({
  onlineId,
  accountId,
  trophyLevel,
  rssPreviewItems,
  navBadges,
  defaultChristmasActive,
  defaultChristmasMessageActive,
  defaultNewYearActive,
  defaultNewYearMessageActive,
  children,
}: {
  onlineId: string;
  accountId: string;
  trophyLevel: number;
  rssPreviewItems: RssPreviewItem[];
  navBadges: Record<DashboardNavBadgeKey, string>;
  defaultChristmasActive: boolean;
  defaultChristmasMessageActive: boolean;
  defaultNewYearActive: boolean;
  defaultNewYearMessageActive: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() || "/";

  const [christmasActive, setChristmasActive] = useState(defaultChristmasActive);
  const [newYearActive, setNewYearActive] = useState(defaultNewYearActive);
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [fireworksEnabled, setFireworksEnabled] = useState(true);
  const [newYearModalOpen, setNewYearModalOpen] = useState(false);
  const [webhookModalOpen, setWebhookModalOpen] = useState(false);
  const [rssOpen, setRssOpen] = useState(false);
  const [rssUrl, setRssUrl] = useState("/rss.xml");
  const [copiedRss, setCopiedRss] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (window.location?.origin) {
      setRssUrl(`${window.location.origin}/rss.xml`);
    }

    const params = new URLSearchParams(window.location.search);
    const rawChristmas = params.get("christmas");
    if (rawChristmas === "1") {
      setChristmasActive(true);
    } else if (rawChristmas === "0") {
      setChristmasActive(false);
    }

    const rawNewYear = params.get("anonovo") ?? params.get("newyear");
    const effectiveNewYear =
      rawNewYear === "1"
        ? true
        : rawNewYear === "0"
          ? false
          : defaultNewYearActive;
    if (rawNewYear === "1" || rawNewYear === "0") {
      setNewYearActive(effectiveNewYear);
    }

    if (rawNewYear === "1") {
      setNewYearModalOpen(true);
      return;
    }

    if (rawNewYear === "0") {
      setNewYearModalOpen(false);
      return;
    }

    if (defaultNewYearMessageActive) {
      let alreadySeen = false;
      try {
        alreadySeen = window.sessionStorage.getItem(NEW_YEAR_SEEN_KEY) === "1";
      } catch {
        alreadySeen = false;
      }
      if (!alreadySeen) {
        setNewYearModalOpen(true);
      }
    }
  }, [defaultNewYearActive, defaultNewYearMessageActive]);

  const handleCloseNewYearModal = () => {
    setNewYearModalOpen(false);
    try {
      window.sessionStorage.setItem(NEW_YEAR_SEEN_KEY, "1");
    } catch {
      // sessionStorage pode estar bloqueado em navegação privada restrita.
    }
  };

  const handleCopyRss = () => {
    const markCopied = () => {
      setCopiedRss(true);
      window.setTimeout(() => setCopiedRss(false), 1800);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(rssUrl).then(markCopied, markCopied);
      } else {
        markCopied();
      }
    } catch {
      markCopied();
    }
  };

  // No celular abre a folha nativa (WhatsApp etc.); sem Web Share, copia o link da rota atual.
  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Jotinha Tracker", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      window.prompt("Copie o link:", url);
    }
  };

  const rssPreview = rssPreviewItems.slice(0, 2);
  const appClassName = [
    "app",
    christmasActive ? "theme-christmas" : "",
    newYearActive ? "theme-newyear" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={appClassName}>
      {christmasActive ? <SnowfallOverlay enabled={snowEnabled} /> : null}
      <FireworksCanvas
        mode="ambient"
        enabled={newYearActive && fireworksEnabled && !newYearModalOpen}
        className="fireworks-ambient-canvas"
      />

      {/* HEADER BENTO */}
      <header className="bento-card header-card">
        {christmasActive ? (
          <div className="christmas-garland" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <span
                key={i}
                className={`christmas-bulb ${CHRISTMAS_BULB_CLASSES[i % CHRISTMAS_BULB_CLASSES.length]}`}
              />
            ))}
          </div>
        ) : null}
        <div className="deco-stripes" aria-hidden="true">
          <span className="s-cyan" />
          <span className="s-purple" />
          <span className="s-pink" />
          <span className="s-gold" />
        </div>
        <div className="header-top">
          <div className="brand-group">
            <Link href="/" className="brand-title-link">
              <h1 className="brand-title">JOTINHA TRACKER</h1>
            </Link>
            <div className="brand-sub">
              <span>
                Monitoramento diário de gameplay PSN em clima Art-Deco de Leonida ·{" "}
                <span className="mono">ID {accountId}</span>
              </span>
            </div>
          </div>
          <div className="header-pills">
            {christmasActive ? (
              <button
                type="button"
                className="pill snow-toggle-btn"
                aria-pressed={snowEnabled}
                onClick={() => setSnowEnabled((prev) => !prev)}
              >
                {snowEnabled ? "❄️ Neve" : "❄️ Neve off"}
              </button>
            ) : null}
            {newYearActive ? (
              <>
                <button
                  type="button"
                  id="openNewYearBtn"
                  className="pill newyear-pill-btn"
                  onClick={() => setNewYearModalOpen(true)}
                >
                  🎆 Feliz 2027
                </button>
                <button
                  type="button"
                  className="pill fireworks-toggle-btn"
                  aria-pressed={fireworksEnabled}
                  onClick={() => setFireworksEnabled((prev) => !prev)}
                >
                  {fireworksEnabled ? "🎇 Fogos" : "🎇 Fogos off"}
                </button>
              </>
            ) : null}
            <span className="pill pill-ai">🤖 Curado por 14 IAs em consenso</span>
            <span className="pill pill-psn">
              {onlineId} · Lv. {formatIntPt(trophyLevel)}
            </span>
            <button
              type="button"
              id="rssToggleBtn"
              className="pill rss-btn"
              aria-expanded={rssOpen}
              aria-controls="rssDrawer"
              onClick={() => setRssOpen((prev) => !prev)}
            >
              📡 Feed RSS
            </button>
            <button
              type="button"
              id="webhookToggleBtn"
              className="pill webhook-btn"
              onClick={() => setWebhookModalOpen(true)}
            >
              🔔 Alertas
            </button>
            <button type="button" className="pill share-btn" onClick={handleShare}>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
              <span aria-live="polite">
                {shareCopied ? "Link copiado!" : "Compartilhar"}
              </span>
            </button>
            <BuyMeACoffeeButton />
          </div>
        </div>
      </header>

      {/* MULTI-PAGE NAVIGATION BAR */}
      <nav className="page-nav" aria-label="Navegação de páginas">
        {DASHBOARD_NAV_ITEMS.map((item) => {
          const active = isNavItemActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`page-nav-link${active ? " is-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <span className="page-nav-label-group">
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </span>
              <span className="page-nav-badge mono">{navBadges[item.badgeKey]}</span>
            </Link>
          );
        })}
      </nav>

      {/* Collapsible RSS Drawer */}
      <section
        id="rssDrawer"
        className="bento-card rss-drawer"
        hidden={!rssOpen}
        aria-label="Assinatura Feed RSS"
      >
        <div className="rss-head">
          <span className="rss-title">
            📡 Feed RSS Oficial — <span className="mono">{onlineId}</span>
          </span>
          <span className="rss-badge">RSS 2.0 + Atom · Autodiscovery</span>
        </div>
        <div className="rss-endpoint">
          <span className="rss-url mono">{rssUrl}</span>
          <div className="rss-actions">
            <button
              type="button"
              id="rssCopyBtn"
              className="rss-copy-btn"
              onClick={handleCopyRss}
            >
              {copiedRss ? "✅ Copiado!" : "📋 Copiar URL"}
            </button>
            <a
              href="/rss.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="rss-open-link"
            >
              ↗ Abrir XML
            </a>
          </div>
        </div>
        {rssPreview.length > 0 ? (
          <div className="rss-items">
            {rssPreview.map((item) => (
              <article key={item.date} className="rss-item">
                <span className="rss-item-meta mono">{item.pubDateFormatted}</span>
                <span className="rss-item-title">{item.title}</span>
                <span className="rss-item-desc">{item.summary}</span>
              </article>
            ))}
          </div>
        ) : (
          <div className="rss-item">
            <span className="rss-item-desc">
              Assim que houver sessões diárias registradas, os resumos aparecerão automaticamente aqui e no arquivo XML.
            </span>
          </div>
        )}
      </section>

      <main className="page-main">{children}</main>

      {/* FOOTER */}
      <footer className="footer-bar">
        <span>
          <strong>Jotinha Tracker</strong> · PSN{" "}
          <span className="mono">{onlineId}</span> (
          <span className="mono">{accountId}</span>)
        </span>
        <span className="mono">Dados sincronizados diariamente via PSN</span>
      </footer>

      {christmasActive && defaultChristmasMessageActive ? <ChristmasModal /> : null}
      <NewYearModal open={newYearModalOpen} onClose={handleCloseNewYearModal} />
      <WebhookModal
        open={webhookModalOpen}
        onClose={() => setWebhookModalOpen(false)}
      />
    </div>
  );
}
