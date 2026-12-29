"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Loader2, Trash2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { notify } from "@/lib/notify"

interface DeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  confirmLabel?: string
  /** What will be deleted. */
  children: ReactNode
  /** A name the user has to type before the button works. */
  typeToConfirm?: string
  disabled?: boolean
  onConfirm: () => Promise<void>
}

/** The frame of every delete question. It closes only when the delete worked: an error leaves it open. */
export function DeleteDialog({
  open,
  onOpenChange,
  title,
  confirmLabel = title,
  children,
  typeToConfirm,
  disabled,
  onConfirm,
}: DeleteDialogProps) {
  const [typed, setTyped] = useState("")
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (open) setTyped("")
  }, [open])

  const handleConfirm = async () => {
    try {
      setPending(true)
      await onConfirm()
      onOpenChange(false)
    } catch (error) {
      notify.error(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Trash2 className="size-5 text-destructive" />
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              {children}
              <p className="text-destructive font-medium">This action cannot be undone.</p>
              {typeToConfirm !== undefined && (
                <div className="space-y-2 pt-2">
                  <Label htmlFor="type-to-confirm">
                    Type <span className="font-mono font-semibold">{typeToConfirm}</span> to confirm
                  </Label>
                  <Input
                    id="type-to-confirm"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    placeholder={typeToConfirm}
                    disabled={pending}
                    autoComplete="off"
                  />
                </div>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={disabled || pending || (typeToConfirm !== undefined && typed !== typeToConfirm)}
          >
            {pending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
