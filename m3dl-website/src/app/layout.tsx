import type { Metadata } from "next";
import { Cairo, Tajawal } from "next/font/google";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { StickyBottomCTA } from "@/components/StickyBottomCTA";

const cairo = Cairo({
  subsets: ["arabic"],
  weight: ["700", "800", "900"],
  variable: "--font-cairo",
  display: "swap",
});

const tajawal = Tajawal({
  subsets: ["arabic"],
  weight: ["400", "500", "700"],
  variable: "--font-tajawal",
  display: "swap",
});

const SITE_URL = "https://m3dl-website.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "معضل — منصة إدارة الجيم الذكية للمتدرب والكابتن ومالك الجيم",
    template: "%s | معضل",
  },
  description:
    "معضل (M3DL): منصة تجمع المتدرب والكابتن ومالك الجيم، وتوفر أدوات لإدارة الاشتراكات والخطط والمتابعة والتواصل والتقارير.",
  keywords: [
    "معضل",
    "M3DL",
    "إدارة جيم",
    "تطبيق جيم",
    "متابعة المتدربين",
    "خطة وجبات",
    "كابتن لياقة",
    "نظام اشتراكات جيم",
  ],
  authors: [{ name: "M3DL Team" }],
  openGraph: {
    type: "website",
    locale: "ar_EG",
    url: SITE_URL,
    siteName: "معضل",
    title: "معضل — منصة إدارة الجيم الذكية",
    description:
      "منصة واحدة تجمع المتدرب والكابتن ومالك الجيم في نظام موحد — تجربة ذكية وشكل احترافي.",
    images: [{ url: "/brand/full-logo-800.png", width: 800, height: 800, alt: "معضل M3DL" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "معضل — منصة إدارة الجيم الذكية",
    description: "منصة واحدة تجمع المتدرب والكابتن ومالك الجيم في نظام موحد.",
    images: ["/brand/full-logo-800.png"],
  },
  icons: { icon: "/brand/mark-512.png" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "معضل",
  alternateName: "M3DL",
  applicationCategory: "HealthApplication",
  operatingSystem: "Web",
  description:
    "منصة إدارة جيم متكاملة تربط المتدربين والكباتن وملاك الجيمات بأدوات اشتراكات وخطط وجبات ومتجر ودردشة وتقارير.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "EGP",
  },
  url: SITE_URL,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} ${tajawal.variable}`}>
      <body className="min-h-screen flex flex-col antialiased">
        <noscript>
          {/* فتح كامل للمحتوى لو الـ JS مقفول */}
          <style>{`[style*="opacity: 0"]{opacity:1!important;filter:none!important;transform:none!important}`}</style>
        </noscript>
        <script
          type="application/ld+json"
          // Escape `<` so the payload can never terminate the script tag,
          // even if a value ever becomes dynamic (defense in depth).
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        <Navbar />
        <main className="flex-1 relative z-10">{children}</main>
        <Footer />
        <StickyBottomCTA />
        <Analytics />
      </body>
    </html>
  );
}
