import type { CurrencyFormatter } from "@/lib/currency";

export type NetWorthChartPoint = {
  date: string;
  assets: number;
  liabilities: number;
  netWorth: number;
};

const COLORS = {
  assets: "#2563eb",
  liabilities: "#e11d48",
  netWorth: "#0f766e",
};

function polylineFor(
  points: NetWorthChartPoint[],
  key: keyof Omit<NetWorthChartPoint, "date">,
  xFor: (index: number) => number,
  yFor: (value: number) => number,
) {
  return points
    .map((point, index) => `${xFor(index)},${yFor(point[key])}`)
    .join(" ");
}

export function NetWorthTrendChart({
  points,
  formatMoney,
}: {
  points: NetWorthChartPoint[];
  formatMoney: CurrencyFormatter;
}) {
  const values = points.flatMap((point) => [
    point.assets,
    point.liabilities,
    point.netWorth,
  ]);
  const width = 640;
  const height = 220;
  const left = 62;
  const right = 12;
  const top = 16;
  const bottom = 36;
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const rawSpan = rawMax - rawMin;
  const padding = rawSpan === 0 ? 1000 : rawSpan * 0.08;
  const minValue = rawMin < 0 ? rawMin - padding : 0;
  const maxValue = rawMax > 0 ? rawMax + padding : padding;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const xFor = (index: number) =>
    left +
    (points.length === 1
      ? plotWidth / 2
      : (index / (points.length - 1)) * plotWidth);
  const yFor = (value: number) =>
    top + ((maxValue - value) / (maxValue - minValue)) * plotHeight;

  if (points.length === 0) {
    return (
      <article className="rounded-md border border-zinc-200 bg-white p-4">
        <h2 className="font-semibold text-zinc-900">Net worth over time</h2>
        <p className="mt-6 text-sm text-zinc-500">
          Log a snapshot to see assets, liabilities, and net worth on this
          chart.
        </p>
      </article>
    );
  }

  return (
    <article className="rounded-md border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-semibold text-zinc-900">Net worth over time</h2>
        <ul className="flex flex-wrap gap-3 text-xs text-zinc-600">
          <li className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-4 rounded-sm"
              style={{ background: COLORS.assets }}
              aria-hidden="true"
            />
            Assets
          </li>
          <li className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-4 rounded-sm"
              style={{ background: COLORS.liabilities }}
              aria-hidden="true"
            />
            Liabilities
          </li>
          <li className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-4 rounded-sm"
              style={{ background: COLORS.netWorth }}
              aria-hidden="true"
            />
            Net worth
          </li>
        </ul>
      </div>
      <div className="mt-2 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-80"
          role="img"
          aria-label="Net worth, assets, and liabilities over time"
        >
          <line
            x1={left}
            x2={width - right}
            y1={yFor(0)}
            y2={yFor(0)}
            className="stroke-zinc-400"
            strokeDasharray="4 4"
          />
          <text x="4" y={top + 4} fontSize="11" className="fill-zinc-500">
            {formatMoney(maxValue)}
          </text>
          <text
            x="4"
            y={height - bottom}
            fontSize="11"
            className="fill-zinc-500"
          >
            {formatMoney(minValue)}
          </text>
          <polyline
            points={polylineFor(points, "assets", xFor, yFor)}
            fill="none"
            stroke={COLORS.assets}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <polyline
            points={polylineFor(points, "liabilities", xFor, yFor)}
            fill="none"
            stroke={COLORS.liabilities}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <polyline
            points={polylineFor(points, "netWorth", xFor, yFor)}
            fill="none"
            stroke={COLORS.netWorth}
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {points.map((point, index) => (
            <g key={point.date}>
              <circle
                cx={xFor(index)}
                cy={yFor(point.assets)}
                r="3.5"
                fill={COLORS.assets}
                pointerEvents="none"
              />
              <circle
                cx={xFor(index)}
                cy={yFor(point.liabilities)}
                r="3.5"
                fill={COLORS.liabilities}
                pointerEvents="none"
              />
              <circle
                cx={xFor(index)}
                cy={yFor(point.netWorth)}
                r={index === points.length - 1 ? 5 : 3.5}
                fill={COLORS.netWorth}
                pointerEvents="none"
              />
            </g>
          ))}
          {points.map((point, index) => {
            const center = xFor(index);
            const bandWidth =
              points.length === 1 ? plotWidth : plotWidth / (points.length - 1);
            const start = Math.max(left, center - bandWidth / 2);
            const end = Math.min(width - right, center + bandWidth / 2);
            return (
              <g key={`hover-${point.date}`}>
                <rect
                  className="trend-band"
                  x={start}
                  y={top}
                  width={Math.max(end - start, 1)}
                  height={plotHeight}
                  fill="transparent"
                >
                  <title>
                    {`${point.date}: net worth ${formatMoney(point.netWorth)}; assets ${formatMoney(point.assets)}; liabilities ${formatMoney(point.liabilities)}`}
                  </title>
                </rect>
                <circle
                  className="trend-halo"
                  cx={center}
                  cy={yFor(point.netWorth)}
                  r="8"
                  fill={COLORS.netWorth}
                  pointerEvents="none"
                />
                <circle
                  className="trend-halo"
                  cx={center}
                  cy={yFor(point.assets)}
                  r="8"
                  fill={COLORS.assets}
                  pointerEvents="none"
                />
                <circle
                  className="trend-halo"
                  cx={center}
                  cy={yFor(point.liabilities)}
                  r="8"
                  fill={COLORS.liabilities}
                  pointerEvents="none"
                />
              </g>
            );
          })}
          {points.map((point, index) => {
            const showLabel =
              points.length <= 8 ||
              index === 0 ||
              index === points.length - 1 ||
              index % 2 === 0;
            if (!showLabel) return null;
            return (
              <text
                key={`label-${point.date}`}
                x={xFor(index)}
                y={height - 10}
                textAnchor={
                  index === 0
                    ? "start"
                    : index === points.length - 1
                      ? "end"
                      : "middle"
                }
                fontSize="10"
                className="fill-zinc-500"
              >
                {point.date}
              </text>
            );
          })}
        </svg>
        <ul className="sr-only">
          {points.map((point) => (
            <li key={`accessible-${point.date}`}>
              {point.date}: net worth {formatMoney(point.netWorth)}, assets{" "}
              {formatMoney(point.assets)}, liabilities{" "}
              {formatMoney(point.liabilities)}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
