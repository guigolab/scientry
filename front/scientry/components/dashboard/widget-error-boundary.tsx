"use client"

import { Component, type ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { forgetFailedAnswers } from "@/lib/swr-config"

interface WidgetErrorBoundaryProps {
  children: ReactNode
  /** Shown in the fallback card, e.g. "recent activity". */
  label: string
}

interface WidgetErrorBoundaryState {
  hasError: boolean
}

/**
 * Isolates one dashboard widget's Suspense/SWR failure from the rest of the page — each widget
 * fetches independently (see `lib/swr-config.ts`'s dashboard keys), so one failing request
 * shouldn't take down the stat cards or projects grid alongside it. React error boundaries must
 * be classes; there's no hook equivalent.
 */
export class WidgetErrorBoundary extends Component<
  WidgetErrorBoundaryProps,
  WidgetErrorBoundaryState
> {
  state: WidgetErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
            <AlertTriangle className="size-6 text-destructive" />
            <p className="text-sm">Couldn&apos;t load {this.props.label}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                forgetFailedAnswers()
                this.setState({ hasError: false })
              }}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      )
    }
    return this.props.children
  }
}
