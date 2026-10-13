import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Tabbar Isolation Harness",
  description: "Local development harness for the reusable @abmex/ui tab system.",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
