import type { Metadata, Viewport } from "next";
import { Alegreya_Sans, Hanken_Grotesk } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import { SyncProvider } from "@/components/sync-provider";
import { TrackerProvider } from "@/components/tracker";
import "./globals.css";

const heading = Alegreya_Sans({ variable: "--font-heading", subsets: ["latin"], weight: ["500", "700", "800"] });
const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Wishkeeper", template: "%s · Wishkeeper" },
  description: "Track your Genshin Impact wishes, pity and 50/50s. Your history stays in your browser.",
};

export const viewport: Viewport = {
  // Lets the bottom bar's background run under the home indicator. The CSS keeps content clear of it.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eff1f5" },
    { media: "(prefers-color-scheme: dark)", color: "#171b26" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable} antialiased`}>
      <body className="min-h-dvh font-sans text-[15px] leading-normal">
        <TrackerProvider>
          <SyncProvider>
            <AppShell>{children}</AppShell>
          </SyncProvider>
        </TrackerProvider>
      </body>
    </html>
  );
}
