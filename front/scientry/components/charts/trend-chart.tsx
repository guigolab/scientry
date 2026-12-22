"use client"

import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { MonthlyPoint } from "@/lib/chart-utils"

interface TrendChartProps {
  data: MonthlyPoint[]
  label: string
}

export function TrendChart({ data, label }: TrendChartProps) {
  const config: ChartConfig = {
    count: { label, color: "var(--chart-1)" },
  }

  return (
    <ChartContainer config={config} className="h-[350px] w-full">
      <AreaChart data={data} margin={{ left: 12, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
        />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <Area
          dataKey="count"
          type="monotone"
          fill="var(--color-count)"
          fillOpacity={0.25}
          stroke="var(--color-count)"
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  )
}
