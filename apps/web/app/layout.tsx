import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "PulseLab — Consumer intelligence",
  description: "Turn customer feedback into clear, evidence-backed product insights.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
