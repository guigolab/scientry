import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Database, ChevronRight } from "lucide-react"

interface ModelCardProps {
  model: {
    name: string
    refModel?: string
    counts: number
    protocols: number
    images: number
  }
  /** Destination; the title is a stretched link so the whole card is clickable and keyboard reachable. */
  href: string
}

export function ModelCard({ model, href }: ModelCardProps) {
  return (
    <Card className="relative h-full transition-colors hover:border-primary/50 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <CardTitle className="text-lg">
                <Link href={href} className="outline-none after:absolute after:inset-0">
                  {model.name}
                </Link>
              </CardTitle>
            </div>
            {model.refModel && (
              <CardDescription className="text-xs text-muted-foreground flex items-center gap-1">
                <ChevronRight className="size-3" />
                References: {model.refModel}
              </CardDescription>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className="text-xs">
              <Database className="mr-1 size-3" />
              {model.counts} {model.counts === 1 ? "record" : "records"}
            </Badge>
            {model.protocols > 0 && (
              <Badge variant="outline" className="text-xs">
                {model.protocols} protocols
              </Badge>
            )}
            {model.images > 0 && (
              <Badge variant="outline" className="text-xs">
                {model.images} images
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
