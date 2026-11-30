import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import { DEFAULT_THEME, THEMES, THEME_STORAGE_KEY } from "@/lib/themes";
import { THEME_COOKIE } from "@/lib/cookies";
import { ToastProvider } from "@/components/ui/ToastProvider";
import CookieConsent from "@/components/site/CookieConsent";
import BackToTop from "@/components/site/BackToTop";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/seo";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "CortexGate: pay-as-you-go multi-LLM gateway",
    template: "%s | CortexGate",
  },
  description:
    "Pooled inference capacity behind one endpoint compatible with the OpenAI, Anthropic and Responses APIs. Per-token billing, no subscription.",
  applicationName: "CortexGate",
  formatDetection: { telephone: false },
  metadataBase: new URL(SITE_URL),
  openGraph: {
    title: "CortexGate: pay-as-you-go multi-LLM gateway",
    description:
      "Pooled inference capacity behind one endpoint compatible with the OpenAI, Anthropic and Responses APIs. Per-token billing, no subscription.",
    url: SITE_URL,
    siteName: SITE_NAME,
    type: "website",
    images: [
      {
        url: absoluteUrl("/opengraph-image"),
        width: 1200,
        height: 630,
        alt: "CortexGate, pay-as-you-go multi-LLM gateway",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CortexGate: pay-as-you-go multi-LLM gateway",
    description:
      "Pooled inference capacity behind one endpoint compatible with the OpenAI, Anthropic and Responses APIs. Per-token billing, no subscription.",
    images: [absoluteUrl("/opengraph-image")],
  },
  robots: { index: true, follow: true },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": absoluteUrl("/#organization"),
      name: SITE_NAME,
      url: SITE_URL,
      logo: absoluteUrl("/icon.svg"),
    },
    {
      "@type": "WebSite",
      "@id": absoluteUrl("/#website"),
      name: SITE_NAME,
      url: SITE_URL,
      inLanguage: "en",
      publisher: { "@id": absoluteUrl("/#organization") },
    },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FDFDFB" },
    { media: "(prefers-color-scheme: dark)", color: "#0D0F12" },
  ],
};

const themeBootstrap = `(function(){try{var ids=${JSON.stringify(
  THEMES.map((theme) => theme.id),
)};var dark=${JSON.stringify(
  THEMES.filter((theme) => theme.scheme === "dark").map((theme) => theme.id),
)};var ckName=${JSON.stringify(
  THEME_COOKIE,
)}+"=";var id=null;var parts=document.cookie?document.cookie.split(";"):[];for(var i=0;i<parts.length;i++){var entry=parts[i].trim();if(entry.indexOf(ckName)===0){id=decodeURIComponent(entry.slice(ckName.length));break;}}if(!id||ids.indexOf(id)<0){id=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});}if(ids.indexOf(id)<0){id=${JSON.stringify(DEFAULT_THEME)};}var el=document.documentElement;el.setAttribute("data-theme",id);el.setAttribute("data-scheme",dark.indexOf(id)<0?"light":"dark");}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className="scroll-smooth"
      data-theme={DEFAULT_THEME}
      data-scheme="light"
      suppressHydrationWarning
    >
      <head>
        <script
          id="cg-theme-bootstrap"
          dangerouslySetInnerHTML={{ __html: themeBootstrap }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className={`${inter.variable} ${mono.variable}`}>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        <ToastProvider>
          {children}
          <CookieConsent />
          <BackToTop />
        </ToastProvider>
      </body>
    </html>
  );
}
