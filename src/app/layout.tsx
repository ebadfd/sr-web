import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Screen Recorder - Free Online Screen Recording & Video Trimming",
  description: "Record your screen for free with our modern, easy-to-use online screen recorder. No downloads required. Trim, edit, and share your recordings instantly.",
  keywords: ["screen recorder", "online screen recording", "free screen recorder", "video trimmer", "screen capture", "record screen online"],
  authors: [{ name: "badfd explorations", url: "https://ebadfd.tech" }],
  creator: "badfd explorations",
  publisher: "badfd explorations",
  robots: "index, follow",
  openGraph: {
    title: "Screen Recorder - Free Online Screen Recording & Video Trimming",
    description: "Record your screen for free with our modern, easy-to-use online screen recorder. No downloads required.",
    type: "website",
    locale: "en_US",
    siteName: "Screen Recorder",
  },
  twitter: {
    card: "summary_large_image",
    title: "Screen Recorder - Free Online Screen Recording",
    description: "Record your screen for free with our modern, easy-to-use online screen recorder.",
  },
  alternates: {
    canonical: "/",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={jetbrainsMono.variable}
    >
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              "name": "Screen Recorder",
              "description": "Free online screen recorder with video trimming capabilities",
              "applicationCategory": "MultimediaApplication",
              "operatingSystem": "Any",
              "offers": {
                "@type": "Offer",
                "price": "0",
                "priceCurrency": "USD"
              },
              "featureList": [
                "Screen recording",
                "Video trimming",
                "No installation required",
                "Modern UI"
              ]
            })
          }}
        />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
