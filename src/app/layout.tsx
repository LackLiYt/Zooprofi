import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: {
    default: "Zooprofi — товари для тварин в Україні",
    template: "%s | Zooprofi",
  },
  description:
    "Корми, іграшки, аксесуари для котів, собак та інших улюбленців. Доставка по Україні.",
  openGraph: {
    siteName: "Zooprofi",
    locale: "uk_UA",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="uk"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
        <header className="border-b">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-xl font-bold">
              Zooprofi
            </Link>
            <nav className="flex items-center gap-4">
              <Link href="/search" className="text-sm hover:underline">
                Каталог
              </Link>
              <Link href="/search" className="text-sm hover:underline">
                Пошук
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t py-6 text-center text-sm text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} Zooprofi. Усі права захищені.</p>
        </footer>
        </Providers>
      </body>
    </html>
  );
}
