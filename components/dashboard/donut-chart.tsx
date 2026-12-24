"use client"

import { useEffect, useState } from "react"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts"
import { formatBRL } from "@/lib/format"
import { cn } from "@/lib/utils"

export function DonutChart({
  title,
  subtitle,
  slices,
  className,
}: {
  title: string
  subtitle: string
  slices: { name: string; value: number; color: string }[]
  className?: string
}) {
  const data = slices.filter((slice) => slice.value > 0)
  const total = data.reduce((sum, slice) => sum + slice.value, 0)
  const percentOf = (value: number) => (total > 0 ? Math.round((value / total) * 100) : 0)
  const [chartMotion, setChartMotion] = useState(false)

  useEffect(() => {
    setChartMotion(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }, [])

  return (
    <section className={cn("salon-surface flex h-full min-h-[460px] flex-col p-5", className)}>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
      {data.length === 0 ? (
        <p className="flex flex-1 items-center text-sm text-muted-foreground">Nada neste período.</p>
      ) : (
        <div className="mt-2 flex flex-1 flex-col items-center justify-center gap-3">
          <div className="h-44 w-full max-w-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={80} paddingAngle={2} stroke="none" isAnimationActive={chartMotion} animationDuration={280}>
                  {data.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "var(--foreground)",
                  }}
                  formatter={(value) => `${formatBRL(Number(value))} · ${percentOf(Number(value))}%`}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="w-full space-y-2 text-sm">
            {data.map((slice) => (
              <li key={slice.name} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: slice.color }} />
                  {slice.name}
                </span>
                <span className="font-medium text-foreground">{percentOf(slice.value)}% · {formatBRL(slice.value)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 border-t border-border pt-2">
              <span className="text-muted-foreground">Total</span>
              <span className="font-semibold text-foreground">{formatBRL(total)}</span>
            </li>
          </ul>
        </div>
      )}
    </section>
  )
}
