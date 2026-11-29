import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest. NOTE: this path and the icon paths below
// must keep a "." in them — src/proxy.ts skips auth for dotted paths, which is
// what lets browsers fetch these without a session during PWA install.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Spending Tracker",
    short_name: "Spending",
    description: "Personal spending entry and analysis",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#171b26",
    theme_color: "#171b26",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
