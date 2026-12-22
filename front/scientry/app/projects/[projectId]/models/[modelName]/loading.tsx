import { Skeleton } from "@/components/ui/skeleton"

export default function ModelDetailsLoading() {
  return (
    <div>
        <div className="flex h-14 items-center justify-between border-b border-border px-4 lg:px-6">
          <Skeleton className="h-6 w-56" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-9 w-20" />
          </div>
        </div>
        <div className="flex flex-col gap-6 p-4 lg:p-6">
          <div className="pb-6 border-b border-border space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-80" />
          </div>
          <Skeleton className="h-16 w-full rounded-xl" />
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
            <div className="flex flex-col gap-6">
              <Skeleton className="h-64 w-full rounded-xl" />
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        </div>
    </div>
  )
}
