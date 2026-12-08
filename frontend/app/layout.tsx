import type { Metadata } from "next";
import { Work_Sans } from "next/font/google";
import "./globals.css";

const workSans = Work_Sans({
  variable: "--font-work-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "GraphRAG Peraturan Akademik ITS",
  description:
    "Tanya jawab Peraturan Akademik ITS dari knowledge graph Neo4j, dengan rule engine untuk aturan pasti seperti batas SKS.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={workSans.variable}>
      <body>{children}</body>
    </html>
  );
}
