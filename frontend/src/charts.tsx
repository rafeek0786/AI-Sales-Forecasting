import { useEffect, useId, useRef, useState } from "react";
import type { HistoricalPoint, ForecastPoint } from "./types";
import { dateLabel, formatNumber } from "./format";
type Point = {
  timestamp: string;
  value: number | null;
  kind: "history" | "forecast";
  observed: boolean;
  lower?: number | null;
  upper?: number | null;
};
export function RevenueChart({
  history,
  future = [],
  units,
  interval = true,
  comparison = [],
}: {
  history: HistoricalPoint[];
  future?: ForecastPoint[];
  units: string;
  interval?: boolean;
  comparison?: { timestamp: string; value: number }[];
}) {
  const id = useId(),
    [hover, setHover] = useState<number | null>(null),
    container = useRef<HTMLDivElement>(null),
    [chartWidth, setChartWidth] = useState(1100);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const resize = () => {
      const size = element.getBoundingClientRect().width;
      if (size > 0) setChartWidth(Math.max(280, size));
    };
    resize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const points: Point[] = [
    ...history.map((p) => ({
      timestamp: p.timestamp,
      value: p.revenue,
      kind: "history" as const,
      observed: p.observed,
    })),
    ...future.map((p) => ({
      timestamp: p.timestamp,
      value: p.forecast_revenue,
      kind: "forecast" as const,
      observed: false,
      lower: p.lower_95,
      upper: p.upper_95,
    })),
  ];
  if (
    !points.some(
      (point) => point.value !== null && Number.isFinite(point.value),
    )
  )
    return (
      <div className="chart-empty">
        No numeric historical observations are available for this scope.
      </div>
    );
  const width = chartWidth,
    height = chartWidth < 600 ? 300 : 400,
    left = chartWidth < 600 ? 52 : 64,
    right = 18,
    top = 28,
    bottom = 45,
    innerWidth = width - left - right,
    innerHeight = height - top - bottom;
  const maxima = [
    ...points.flatMap((p) => [p.value, p.upper]),
    ...comparison.map((p) => p.value),
  ].filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );
  const max = Math.max(...maxima, 1) * 1.12;
  const x = (i: number) =>
    left + (i / Math.max(1, points.length - 1)) * innerWidth;
  const y = (v: number) => top + innerHeight - (v / max) * innerHeight;
  function line(kind: "history" | "forecast") {
    let path = "",
      continuing = false;
    points.forEach((point, index) => {
      if (
        point.kind !== kind ||
        point.value === null ||
        !Number.isFinite(point.value)
      ) {
        continuing = false;
        return;
      }
      path += `${continuing ? "L" : "M"}${x(index)},${y(point.value)} `;
      continuing = true;
    });
    return path;
  }
  const historical = line("history"),
    predicted = line("forecast"),
    validationPath = comparison
      .map(
        (point, index) => `${index ? "L" : "M"}${x(index)},${y(point.value)}`,
      )
      .join(" ");
  const actualIndices = points
    .map((p, i) => (p.kind === "history" && p.value !== null ? i : -1))
    .filter((i) => i >= 0);
  const first = actualIndices[0],
    last = actualIndices[actualIndices.length - 1];
  const area =
    historical &&
    !history.some((point) => point.revenue === null) &&
    first !== undefined &&
    last !== undefined
      ? `${historical} L${x(last)},${top + innerHeight} L${x(first)},${top + innerHeight} Z`
      : "";
  const intervalPoints = points
    .map((p, i) => ({ ...p, index: i }))
    .filter(
      (p) =>
        p.kind === "forecast" &&
        typeof p.lower === "number" &&
        typeof p.upper === "number" &&
        Number.isFinite(p.lower) &&
        Number.isFinite(p.upper),
    );
  const band =
    interval && intervalPoints.length === future.length && intervalPoints.length
      ? intervalPoints
          .map(
            (p, i) => `${i ? "L" : "M"}${x(p.index)},${y(p.upper as number)}`,
          )
          .join(" ") +
        " " +
        [...intervalPoints]
          .reverse()
          .map((p) => `L${x(p.index)},${y(p.lower as number)}`)
          .join(" ") +
        " Z"
      : "";
  const selected = hover === null ? null : points[hover];
  const compared = hover === null ? null : comparison[hover]?.value;
  const text = selected
    ? `${dateLabel(selected.timestamp, true)} · ${selected.kind === "forecast" ? "Forecast, not observed" : selected.observed ? "Historical observation" : "Assumed zero / unavailable observation"} · ${formatNumber(selected.value, 2)} ${units}${typeof compared === "number" ? ` · Historical holdout prediction ${formatNumber(compared, 2)} ${units}` : ""}`
    : "Move across the chart, or focus it and use Left/Right arrows to inspect actual values.";
  return (
    <div className="revenue-chart" ref={container}>
      <div className="chart-topline">
        <span>
          REVENUE <b>{units}</b>
        </span>
        <span className="chart-interaction">
          HOVER OR USE ARROW KEYS TO INSPECT
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        tabIndex={0}
        role="img"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-desc`}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const position = ((event.clientX - rect.left) / rect.width) * width;
          setHover(
            Math.max(
              0,
              Math.min(
                points.length - 1,
                Math.round(
                  ((position - left) / innerWidth) * (points.length - 1),
                ),
              ),
            ),
          );
        }}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(event) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            setHover((current) =>
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? points.length - 1
                  : Math.max(
                      0,
                      Math.min(
                        points.length - 1,
                        (current ?? points.length - 1) +
                          (event.key === "ArrowLeft" ? -1 : 1),
                      ),
                    ),
            );
          }
        }}
      >
        <title id={`${id}-title`}>
          {comparison.length
            ? "Recorded actual revenue and historical holdout predictions"
            : "Recorded historical revenue and separately labelled future forecasts"}{" "}
          in {units}
        </title>
        <desc id={`${id}-desc`}>
          Blue solid line is history. Amber dashed line is a model forecast,
          never an observation. Actual model intervals appear only when
          supported. Missing observations are not invented.
        </desc>
        <defs>
          <linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2563eb" stopOpacity=".3" />
            <stop offset="1" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((tick) => (
          <g key={tick}>
            <line
              x1={left}
              x2={width - right}
              y1={top + (tick * innerHeight) / 4}
              y2={top + (tick * innerHeight) / 4}
              stroke="#263246"
              strokeDasharray="3 5"
            />
            <text
              x={left - 13}
              y={top + (tick * innerHeight) / 4 + 4}
              textAnchor="end"
              className="chart-label"
            >
              {formatNumber(max * (1 - tick / 4))}
            </text>
          </g>
        ))}
        {Array.from({ length: width < 600 ? 4 : 6 }, (_, tick) => tick).map(
          (tick) => {
            const ticks = width < 600 ? 3 : 5;
            const i = Math.round(((points.length - 1) * tick) / ticks);
            return (
              <text
                key={tick}
                x={x(i)}
                y={height - 14}
                textAnchor={
                  tick === 0
                    ? "start"
                    : tick === (width < 600 ? 3 : 5)
                      ? "end"
                      : "middle"
                }
                className="chart-label"
              >
                {dateLabel(points[i].timestamp)}
              </text>
            );
          },
        )}
        {area && <path d={area} fill={`url(#${id}-area)`} />}
        <path
          d={historical}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.3"
          vectorEffect="non-scaling-stroke"
        />
        {validationPath && (
          <path
            d={validationPath}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2.3"
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {band && <path d={band} fill="#f59e0b" fillOpacity=".14" />}
        {predicted && (
          <>
            <line
              x1={x(history.length - 1)}
              x2={x(history.length - 1)}
              y1={top}
              y2={top + innerHeight}
              stroke="#f59e0b"
              strokeDasharray="4 5"
              strokeOpacity=".45"
            />
            <path
              d={predicted}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.4"
              strokeDasharray="7 5"
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={Math.min(x(history.length - 1) + 10, width - 110)}
              y="18"
              className="forecast-label"
            >
              FORECAST →
            </text>
          </>
        )}
        {selected && selected.value !== null && (
          <>
            <line
              x1={x(hover as number)}
              x2={x(hover as number)}
              y1={top}
              y2={top + innerHeight}
              stroke="#a9bad4"
              strokeDasharray="3 4"
            />
            <circle
              cx={x(hover as number)}
              cy={y(selected.value)}
              r="5"
              fill={selected.kind === "forecast" ? "#f59e0b" : "#38bdf8"}
              stroke="#0b1120"
              strokeWidth="3"
            />
          </>
        )}
      </svg>
      {comparison.length > 0 && (
        <div className="comparison-key">
          <span>
            <i className="blue" />
            Recorded actual
          </span>
          <span>
            <i className="amber" />
            Historical holdout prediction
          </span>
        </div>
      )}
      <div
        className={`chart-readout ${selected ? "selected" : ""}`}
        role="status"
        aria-live="polite"
      >
        {text}
      </div>
    </div>
  );
}
export function Bars({
  rows,
  format = "number",
}: {
  rows: { name: string; value: number }[];
  format?: "number" | "percent";
}) {
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <div className="horizontal-bars">
      {rows.length ? (
        rows.map((row, index) => (
          <div key={row.name}>
            <div>
              <span>
                <i>{String(index + 1).padStart(2, "0")}</i>
                {row.name}
              </span>
              <strong>
                {formatNumber(row.value, format === "percent" ? 1 : 0)}
                {format === "percent" ? "%" : ""}
              </strong>
            </div>
            <span className="bar-track">
              <i style={{ width: `${(row.value / max) * 100}%` }} />
            </span>
          </div>
        ))
      ) : (
        <p className="empty-inline">No matching observations.</p>
      )}
    </div>
  );
}
export function PeriodChart({
  rows,
  units,
}: {
  rows: { period: string; revenue: number }[];
  units: string;
}) {
  const id = useId(),
    max = Math.max(...rows.map((row) => row.revenue), 1);
  if (!rows.length)
    return <div className="chart-empty">No period totals in this scope.</div>;
  const step = 600 / rows.length;
  return (
    <svg
      className="period-chart"
      viewBox="0 0 660 255"
      role="img"
      aria-labelledby={id}
    >
      <title id={id}>
        Recorded revenue totals in {units}.{" "}
        {rows.map((row) => `${row.period}: ${row.revenue}`).join("; ")}. First
        and last periods may be partial.
      </title>
      {[0, 1, 2].map((i) => (
        <line
          key={i}
          x1="42"
          x2="642"
          y1={20 + i * 90}
          y2={20 + i * 90}
          stroke="#283449"
          strokeDasharray="3 5"
        />
      ))}
      {rows.map((row, index) => (
        <g key={row.period}>
          <rect
            x={43 + index * step + step * 0.15}
            y={200 - (row.revenue / max) * 170}
            width={step * 0.7}
            height={(row.revenue / max) * 170}
            rx="4"
            fill={index === rows.length - 1 ? "#f59e0b" : "#2563eb"}
          >
            <title>
              {row.period}: {formatNumber(row.revenue)} {units}
            </title>
          </rect>
          <text
            x={43 + index * step + step * 0.5}
            y="229"
            textAnchor="middle"
            className="chart-label"
          >
            {row.period}
          </text>
        </g>
      ))}
    </svg>
  );
}
