import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "M3DL — All-in-One Gym & Fitness Platform",
    template: "%s | M3DL",
  },
  description:
    "The unified platform connecting Gym Owners, Coaches, and Members. Automate revenue, track workouts, nutrition, and engagement with ease.",
  keywords: ["Gym Management", "Workout Tracker", "Fitness Platform", "M3DL", "Coach Management", "Gym Software"],
  authors: [{ name: "M3DL Team" }],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://m3dl.com",
    siteName: "M3DL",
    title: "M3DL — All-in-One Gym & Fitness Platform",
    description: "Connect Gym Owners, Coaches, and Members in a high-tech ecosystem.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "M3DL Platform" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "M3DL — All-in-One Gym & Fitness Platform",
    description: "Connect Gym Owners, Coaches, and Members in a high-tech ecosystem.",
    images: ["/og-image.png"],
  },
  metadataBase: new URL("https://m3dl.com"),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" class="dark scroll-smooth">
      <body class="antialiased bg-[#08101f] text-white min-h-screen flex flex-col">
        {children}
      </body>
    </html>
  );
}
