import type { Metadata, Viewport } from "next";
import { Red_Hat_Display, Commissioner, Reddit_Mono } from "next/font/google";
import "./globals.css";

const redHatDisplay = Red_Hat_Display({
  subsets: ["latin"],
  variable: "--font-red-hat-display",
  display: "swap",
});

const commissioner = Commissioner({
  subsets: ["latin"],
  variable: "--font-commissioner",
  display: "swap",
});

const redditMono = Reddit_Mono({
  subsets: ["latin"],
  variable: "--font-reddit-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lector Local PDF — Gratuito y privado para estudiar",
  description:
    "Lector y editor de PDF gratuito, rápido y 100 % local para estudiantes universitarios. Sin cuentas, sin marcas de agua y con soporte sin conexión.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#20398F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      data-theme="light"
      className={`${redHatDisplay.variable} ${commissioner.variable} ${redditMono.variable}`}
    >
      <body className="antialiased selection:bg-highlight-yellow selection:text-[#1A1B21]">
        {children}
      </body>
    </html>
  );
}
