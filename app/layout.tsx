import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lead CRM",
  description: "Simple lead CRUD app"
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
