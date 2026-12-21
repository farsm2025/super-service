import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: process.env.VERCEL_ENV==="preview"?"Super Équipe – Test rappels":"SuperEquipe Rendez-vous",
    short_name: process.env.VERCEL_ENV==="preview"?"SuperEquipe Test":"SuperEquipe",
    description: "Gestion des rendez-vous SuperEquipe",
    start_url: "/gestion",
    display: "standalone",
    background_color: "#f5f7f8",
    theme_color: "#10263b",
    icons: [
      { src: "/superequipe-icon.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/superequipe-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
