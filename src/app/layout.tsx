import type { Metadata, Viewport } from "next";
import { Rethink_Sans } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";

const rethink = Rethink_Sans({ subsets: ["latin"], variable: "--font-rethink", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Scriptr", template: "%s · Scriptr" },
  description: "A personal journal for sermons and Bible study.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f7" },
    { media: "(prefers-color-scheme: dark)", color: "#111113" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={rethink.variable}>
      <body className="min-h-dvh">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
