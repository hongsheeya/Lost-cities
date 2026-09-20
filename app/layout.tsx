import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lost Cities · 미지의 도시, 당신의 한 수",
  description: "다섯 개의 탐험대와 세 번의 여정. AI 또는 온라인 친구와 즐기는 2인 탐험 카드게임.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
