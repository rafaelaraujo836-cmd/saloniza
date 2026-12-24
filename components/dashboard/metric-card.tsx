"use client"

import { cn } from "@/lib/utils"
import { TrendingUp, TrendingDown } from "lucide-react"
import type { LucideIcon } from "lucide-react"

interface MetricCardProps {
  title: string
  value: React.ReactNode
  change: string
  changeType: "positive" | "negative" | "neutral"
  icon: LucideIcon
  delay?: number
  valueClassName?: string
}

export function MetricCard({
  title,
  value,
  change,
  changeType,
  icon: Icon,
  delay = 0,
  valueClassName,
}: MetricCardProps) {
  return (
    <article
      className="salon-surface group relative overflow-hidden p-5 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/30"
      style={{ animationDelay: `${delay * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{title}</span>
        <div className="flex size-9 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
          <Icon className="size-4" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={cn("text-2xl font-semibold tracking-tight text-foreground xl:text-3xl", valueClassName)}>
          {value}
        </span>
        <div
          className={cn(
            "mb-1 flex items-center gap-1 text-sm font-medium",
            changeType === "positive" && "text-success",
            changeType === "negative" && "text-destructive",
            changeType === "neutral" && "text-muted-foreground",
          )}
        >
          {changeType === "positive" && <TrendingUp className="size-3.5" />}
          {changeType === "negative" && <TrendingDown className="size-3.5" />}
          <span>{change}</span>
        </div>
      </div>
    </article>
  )
}
