import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { getCurrentMember } from "@/lib/auth";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "CSG Racing Purchasing", template: "%s · CSG Racing Purchasing" },
  description: "Purchase requests, approvals and deliveries for CSG Racing.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The theme is saved per user. Signed-out pages follow the device.
  const member = await getCurrentMember();
  return (
    <html lang="en-GB" data-theme={member?.theme ?? "system"} className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
