"use client"

import { Toaster } from "sonner"
import { SWRConfig } from "swr"
import { swrConfig } from "@/lib/swr-config"
import { KeyboardShortcutsProvider } from "@/components/keyboard-shortcuts-provider"

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={swrConfig}>
      <KeyboardShortcutsProvider>
        {children}
        <Toaster richColors position="top-right" closeButton />
      </KeyboardShortcutsProvider>
    </SWRConfig>
  )
}
