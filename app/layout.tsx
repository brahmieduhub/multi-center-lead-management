import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Brahmi EduHUB Services",
  description: "Brahmi EduHUB Services"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}
