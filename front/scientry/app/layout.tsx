import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { AuthProvider } from "@/contexts/auth-context"
import { SidebarStoreProvider } from "@/stores/sidebar-store"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppFrame } from "@/components/app-frame"
import { AppProviders } from "@/components/app-providers"
import { ThemeProvider } from "@/components/theme-provider"
import "./globals.css"

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
})
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
})

export const metadata: Metadata = {
  title: "ResearchHub - Data Management Platform",
  description: "Hybrid ELN/LIMS for managing research projects, models, and experimental data",
  icons: {
    icon: [
      {
        url: "/icon-light-32x32.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icon-dark-32x32.png",
        media: "(prefers-color-scheme: dark)",
      },
      {
        url: "/icon.svg",
        type: "image/svg+xml",
      },
    ],
    apple: "/apple-icon.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geist.variable} ${geistMono.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <AppProviders>
            <AuthProvider>
              <SidebarStoreProvider defaultOpen={true}>
                <SidebarProvider>
                  <AppFrame>{children}</AppFrame>
                </SidebarProvider>
              </SidebarStoreProvider>
            </AuthProvider>
          </AppProviders>
        </ThemeProvider>
      </body>
    </html>
  )
}
