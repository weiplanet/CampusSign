import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// One face for the whole product, headline and text alike: the headlines are the
// same Inter at 700. The variable axis covers every weight the interface asks for,
// and the font ships with the app rather than being borrowed from the operating
// system, so every machine renders the same design.
const body = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: { default: "CampusSign", template: "%s · CampusSign" },
  description: "Turn school notices into approved, multilingual screen campaigns.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={body.variable}>
      <body>{children}</body>
    </html>
  );
}
