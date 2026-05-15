import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";
import { Header } from "@/components/header";
import { CompanyProvider } from "@/contexts/CompanyContext";
import { SeedBootstrap } from "@/components/seed/SeedBootstrap";

export const metadata: Metadata = {
  title: "경쟁사 분석 도구",
  description: "한국, 미국, 일본, 유럽, 호주 공시 데이터 통합 분석",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-canvas text-text-primary">
        <SeedBootstrap />
        <CompanyProvider>
          <Header />
          <div className="flex flex-1 min-h-0">
            <Sidebar />
            <main className="flex-1 overflow-auto">{children}</main>
          </div>
        </CompanyProvider>
      </body>
    </html>
  );
}
