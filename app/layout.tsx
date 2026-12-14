import type { Metadata } from "next";
import { JetBrains_Mono, Press_Start_2P } from "next/font/google";

import { ThemeProvider } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

import "./globals.css";

const pixelFont = Press_Start_2P({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-pixel",
  display: "swap",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Pixel Art Studio",
    template: "%s · Pixel Art Studio",
  },
  description:
    "A tiny, deliberate maker's studio for pixel art — coming to a console near you.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={cn(
          pixelFont.variable,
          monoFont.variable,
          "min-h-svh bg-background font-mono text-foreground antialiased",
        )}
      >
        <ThemeProvider defaultTheme="dark">{children}</ThemeProvider>
      </body>
    </html>
  );
}
