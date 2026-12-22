"use client"

import { useRef, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Download, Loader2, X } from "lucide-react"
import { notify } from "@/lib/notify"
import { exportNodeAsPng } from "@/lib/chart-utils"

interface ChartCardProps {
  title: string
  description?: string
  filename: string
  onDismiss?: () => void
  children: React.ReactNode
}

export function ChartCard({ title, description, filename, onDismiss, children }: ChartCardProps) {
  const contentRef = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)

  const handleDownload = async () => {
    if (!contentRef.current) return
    setExporting(true)
    try {
      await exportNodeAsPng(contentRef.current, filename)
      notify.success("Chart downloaded")
    } catch (error) {
      notify.error(error)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle>{title}</CardTitle>
            {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={handleDownload} disabled={exporting}>
              {exporting ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : (
                <Download className="size-4 mr-2" />
              )}
              Download
            </Button>
            {onDismiss && (
              <Button variant="ghost" size="icon" onClick={onDismiss} aria-label="Dismiss chart">
                <X className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div ref={contentRef} className="bg-card p-2">
          {children}
        </div>
      </CardContent>
    </Card>
  )
}
