import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Offset of the last page that has rows: where a list goes when the page it shows lost its last row. */
export function lastPageOffset(total: number, limit: number) {
  return Math.floor((total - 1) / limit) * limit
}
