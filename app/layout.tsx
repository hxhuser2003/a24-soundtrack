import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Score of You",
  description: "Pick five A24 titles. Get the soundtrack of your taste. An unofficial fan project.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
