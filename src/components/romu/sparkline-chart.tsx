import React from "react";
import { ROMU_COLORS } from "@/lib/colors";

interface SparklineChartProps {
  data: number[];
  variant?: "users" | "earnings";
  height?: number;
  className?: string;
}

export function SparklineChart({
  data,
  variant = "users",
  height = 56,
  className,
}: SparklineChartProps) {
  const width = 280;
  const paddingX = 4;
  const paddingY = 8;

  // Fewer than two points can't make a line: draw a flat one instead.
  const series = data.length >= 2 ? data : [data[0] ?? 0, data[0] ?? 0];

  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min || 1;

  const points = series.map((val, index) => {
    const x = paddingX + (index / (series.length - 1)) * (width - paddingX * 2);
    const y =
      height -
      paddingY -
      ((val - min) / range) * (height - paddingY * 2);
    return { x, y };
  });

  // Build smooth curve path using bezier
  const pathD = points.reduce((acc, point, i, arr) => {
    if (i === 0) return `M ${point.x} ${point.y}`;
    const prev = arr[i - 1];
    const cx1 = prev.x + (point.x - prev.x) / 2;
    const cy1 = prev.y;
    const cx2 = prev.x + (point.x - prev.x) / 2;
    const cy2 = point.y;
    return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${point.x} ${point.y}`;
  }, "");

  const lastPoint = points[points.length - 1];
  const areaD = `${pathD} L ${lastPoint.x} ${height} L ${points[0].x} ${height} Z`;

  const gradientId = `terracotta-grad-${variant}`;

  return (
    <div className={className} style={{ width: "100%", height }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor={ROMU_COLORS.accent.DEFAULT}
              stopOpacity={0.18}
            />
            <stop
              offset="100%"
              stopColor={ROMU_COLORS.accent.DEFAULT}
              stopOpacity={0.0}
            />
          </linearGradient>
        </defs>

        {/* Gradient fill */}
        <path d={areaD} fill={`url(#${gradientId})`} />

        {/* Line stroke */}
        <path
          d={pathD}
          fill="none"
          stroke={ROMU_COLORS.accent.DEFAULT}
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Terminal dot */}
        {lastPoint && (
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="3"
            fill={ROMU_COLORS.accent.DEFAULT}
          />
        )}
      </svg>
    </div>
  );
}

