import type { Metadata } from "next";
import { HomeLink } from "@/components/home-link";
import { PageFrame } from "@/components/layout-composition";
import { Button } from "@/components/ui/button";
import "./globals.css";

export const metadata: Metadata = {
  title: "GitHub Repo Search",
  description: "キーワードからGitHubの公開リポジトリを探せます。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body>
        <Button variant="outline" className="sr-only focus:not-sr-only" asChild>
          <a href="#main-content">メインコンテンツへ</a>
        </Button>
        <PageFrame>
          <header>
            <HomeLink brand>GitHub Repo Search</HomeLink>
          </header>
          {children}
        </PageFrame>
      </body>
    </html>
  );
}
