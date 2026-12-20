import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jotinha Tracker — Estatísticas PSN",
  description:
    "Dashboard diário de gameplay, troféus e platinas da PSN em estética Vice City.",
  alternates: {
    types: {
      "application/rss+xml": [
        { url: "/rss.xml", title: "Jotinha Tracker — Feed RSS" },
      ],
    },
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
