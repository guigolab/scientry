import type React from "react"
import type { Metadata } from "next"
import { Archivo, JetBrains_Mono } from "next/font/google"
import { AuthProvider } from "@/contexts/auth-context"
import { SidebarStoreProvider } from "@/stores/sidebar-store"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppFrame } from "@/components/app-frame"
import { AppProviders } from "@/components/app-providers"
import { ThemeProvider } from "@/components/theme-provider"
import "./globals.css"

// Archivo's width axis gives the condensed caps on tape labels from the same family as the UI text.
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
})
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
})

export const metadata: Metadata = {
  title: "Scientry - Data Management Platform",
  description: "Hybrid ELN/LIMS for managing research projects, models, and experimental data",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${archivo.variable} ${jetbrainsMono.variable} font-sans antialiased`}>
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
