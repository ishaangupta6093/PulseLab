import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "PulseLab Care — Patient experience insights",
  description: "Review patient feedback themes and evidence with your care team.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
