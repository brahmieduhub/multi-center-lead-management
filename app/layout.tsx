import "./globals.css";
import type { Metadata } from "next";
import { AuthProvider } from "./components/auth-context";
import ClientShell from "./components/ClientShell";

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
        <AuthProvider>
          <ClientShell>{children}</ClientShell>
        </AuthProvider>
      </body>
    </html>
  );
}
