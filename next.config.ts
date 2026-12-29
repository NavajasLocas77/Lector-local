import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Exportación 100 % estática lista para Tauri v2 (.exe liviano, bajo consumo de RAM)
  output: "export",
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      // pptxgenjs incluye imports condicionales "node:*" que nunca se ejecutan en el navegador/Tauri
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource: { request: string }) => {
          resource.request = resource.request.replace(/^node:/, "");
        })
      );
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        https: false,
        http: false,
        path: false,
        os: false,
        stream: false,
        zlib: false,
      };
    }
    return config;
  },
};

export default nextConfig;
