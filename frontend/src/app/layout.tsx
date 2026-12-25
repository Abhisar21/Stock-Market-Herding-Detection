import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HBD — Stock Market Herding Behavior Detector",
  description: "Real-time machine learning detection of herding behavior in the stock market.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
