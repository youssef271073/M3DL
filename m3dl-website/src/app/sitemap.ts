import type { MetadataRoute } from "next";

const SITE_URL = "https://m3dl-website.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/features", "/pricing", "/members", "/coaches", "/owners", "/about", "/contact", "/screenshots", "/terms", "/privacy"];
  return routes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: route === "" ? 1 : 0.7,
  }));
}
