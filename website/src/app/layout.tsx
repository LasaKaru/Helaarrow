import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://helarrow.com"),
  title: "HELARROW — Draw the Line. Loose the Arrow. Become the Crow.",
  description:
    "A stylised ink-and-paper action-archery game: open fields, fights against masked ogres, shapeshifting into a crow, and co-op & PvP multiplayer. Available on Steam, Epic, Xbox and Android. By HelaO2.",
  keywords: [
    "HELARROW",
    "action archery",
    "ink game",
    "open world",
    "co-op",
    "PvP",
    "Steam",
    "HelaO2",
    "Sri Lanka game",
    "ink and paper",
    "Epic Games",
    "Xbox",
    "Android",
  ],
  authors: [{ name: "HelaO2", url: "https://helao2.com" }],
  openGraph: {
    title: "HELARROW — The Ink Wilds",
    description:
      "A hand-drawn action-archery adventure. Draw the line. Loose the arrow. Become the crow.",
    url: "https://helarrow.com",
    siteName: "HELARROW",
    images: [
      {
        url: "/images/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "HELARROW hero artwork",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "HELARROW — The Ink Wilds",
    description:
      "A hand-drawn action-archery adventure by HelaO2.",
    images: ["/images/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <script
          id="helarrow-theme-init"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var t = localStorage.getItem('helarrow_theme');
                  if (t === 'light' || t === 'dark') {
                    document.documentElement.setAttribute('data-theme', t);
                  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
                    document.documentElement.setAttribute('data-theme', 'light');
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
        {children}
      </body>
    </html>
  );
}
