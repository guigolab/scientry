"use client"

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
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
    count: { label },
  }

  return (
    <ChartContainer config={config} className="h-[350px] w-full">
      <AreaChart data={data} margin={{ left: 12, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} />
        <YAxis width={44} allowDecimals={false} tickLine={false} axisLine={false} />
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
          fill="var(--chart-1)"
          fillOpacity={0.25}
          stroke="var(--chart-1)"
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  )
}
