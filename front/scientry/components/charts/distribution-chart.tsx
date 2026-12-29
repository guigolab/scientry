"use client"

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { CHART_COLORS, type DistributionPoint } from "@/lib/chart-utils"

interface DistributionChartProps {
  data: DistributionPoint[]
  label: string
  variant?: "bar" | "pie" | "doughnut"
}

export function DistributionChart({ data, label, variant = "bar" }: DistributionChartProps) {
  const config: ChartConfig = {
    value: { label },
    ...Object.fromEntries(data.map((d) => [d.name, { label: d.name }])),
  }

  if (variant === "pie" || variant === "doughnut") {
    return (
      <ChartContainer config={config} className="mx-auto h-[350px] w-full max-w-[420px]">
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" />} />
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={variant === "doughnut" ? 60 : 0}
            outerRadius={130}
            strokeWidth={2}
          >
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <ChartLegend content={<ChartLegendContent nameKey="name" />} />
        </PieChart>
      </ChartContainer>
    )
  }

  return (
    <ChartContainer config={config} className="h-[350px] w-full">
      <BarChart data={data} margin={{ left: 12, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} />
        <YAxis width={44} allowDecimals={false} tickLine={false} axisLine={false} />
        <XAxis
          dataKey="name"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval={0}
          angle={data.length > 6 ? -30 : 0}
          textAnchor={data.length > 6 ? "end" : "middle"}
          height={data.length > 6 ? 60 : 30}
        />
        <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]}>
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}
