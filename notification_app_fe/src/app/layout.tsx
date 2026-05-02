import type { Metadata } from "next";
import Providers from "./providers";

export const metadata: Metadata = {
  title: "Campus Notifications",
  description: "Placements, results, and events — all in one place",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
