import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Exportación 100 % estática lista para Tauri v2 (.exe liviano, bajo consumo de RAM)
  output: "export",
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
