import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Afterimage",
  description: "Pick five A24 titles. Hear the music they leave behind. An unofficial fan project.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
