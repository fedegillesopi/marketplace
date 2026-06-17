import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dubai Market - Buy and Sell in Dubai",
  description: "Classified marketplace for Dubai, UAE",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
