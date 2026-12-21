export const SITE_URL = process.env.VERCEL_ENV==="preview"
  ? (process.env.VERCEL_URL?`https://${process.env.VERCEL_URL}`:"http://localhost:3000")
  : process.env.SUPEREQUIPE_CANONICAL === "true" ? "https://superequipe.ch" : "https://super-service.ch";

export const SITE_LAUNCHED = process.env.SITE_LAUNCHED === "true" && process.env.VERCEL_ENV !== "preview";

export function absoluteUrl(path = "/", origin = SITE_URL) {
  return new URL(path, origin).toString();
}

export function safeSiteOrigin(requestUrl: string) {
  const url = new URL(requestUrl);
  const hostname = url.hostname.toLowerCase();

  if (hostname === "super-service.ch" || hostname === "superequipe.ch" || hostname.endsWith(".vercel.app")) {
    return url.origin;
  }

  return SITE_URL;
}
