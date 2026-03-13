import { Space_Grotesk, Space_Mono } from "next/font/google";
import "./globals.css";

const primaryFont = Space_Grotesk({
  variable: "--primary-font",
  subsets: ["latin"],
});

const secondaryFont = Space_Mono({
  variable: "--secondary-font",
  weight: ["400", "700"],
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${primaryFont.variable} ${secondaryFont.variable}`}>
        {children}
      </body>
    </html>
  );
}
