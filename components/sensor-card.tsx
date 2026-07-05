"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import type { LucideIcon } from "lucide-react"

interface SensorCardProps {
  title: string
  value: number | string | null | undefined
  unit: string
  icon: LucideIcon
  status: "good" | "warning" | "danger"
  isLoading: boolean
}

export function SensorCard({
  title,
  value,
  unit,
  icon: Icon,
  status,
  isLoading,
}: SensorCardProps) {
  const statusColors = {
    good: "bg-success/10 text-success border-success/20",
    warning: "bg-warning/10 text-warning border-warning/20",
    danger: "bg-destructive/10 text-destructive border-destructive/20",
  }

  const statusBgColors = {
    good: "bg-success",
    warning: "bg-warning",
    danger: "bg-destructive",
  }

  const statusLabels = {
    good: "Normal",
    warning: "Warning",
    danger: "Critical",
  }

  const displayValue =
    value !== undefined &&
    value !== null &&
    !isNaN(Number(value))
      ? Number(value).toFixed(1)
      : "--"

  return (
    <Card className="bg-card border-border">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>

        <div className="p-2 rounded-lg bg-secondary">
          <Icon className="h-4 w-4 text-primary" />
        </div>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-24 bg-muted" />
            <Skeleton className="h-5 w-16 bg-muted" />
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-bold text-card-foreground">
                {displayValue}
              </span>

              <span className="text-sm text-muted-foreground">
                {unit}
              </span>
            </div>

            <div className="flex items-center gap-2 mt-2">
              <div
                className={cn(
                  "h-2 w-2 rounded-full",
                  statusBgColors[status]
                )}
              />

              <span
                className={cn(
                  "text-xs font-medium px-2 py-0.5 rounded-full border",
                  statusColors[status]
                )}
              >
                {statusLabels[status]}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}