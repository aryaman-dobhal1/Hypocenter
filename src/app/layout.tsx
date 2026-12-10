import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { Experience } from "@/components/shell/experience";
import { MobileNav } from "@/components/shell/top-bar";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "Hypocenter: fifty years of earthquakes on a 3D Earth", template: "%s · Hypocenter" },
  description:
    "Explore every M4.5+ earthquake since 1975 on an interactive 3D globe: a 50-year time machine, live USGS data, a cutaway through the planet and an archive of historic earthquakes.",
  applicationName: "Hypocenter",
};

export const viewport: Viewport = {
  themeColor: "#05070b",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <body>
        <Experience>{children}</Experience>
        <MobileNav />
      </body>
    </html>
  );
}
