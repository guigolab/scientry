import { useRef } from "react"

/**
 * For the content of a dialog: when it closes, the focus goes back to where it was. Radix does this only for a dialog
 * with a Trigger, and ours are opened by state.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement as HTMLElement | null
    },
    onCloseAutoFocus: () => opener.current?.focus(),
  }
}
