import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://m3dl.com';
  const routes = [
    '',
    '/features',
    '/owners',
    '/coaches',
    '/members',
    '/pricing',
    '/screenshots',
    '/about',
    '/contact',
    '/terms',
    '/privacy',
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: route === '' ? 1 : 0.8,
  }));
}
