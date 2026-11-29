import Link from "next/link";
import type {
  RollingTrendPoint,
  SavingsRateComparison,
} from "@/lib/comparisons";
import type {
  CurrencyFormatter,
  PercentageFormatter,
  PointsFormatter,
} from "@/lib/currency";

/** Renders an unavailable rate (a period with no income) as a dash. */
export function savingsRateLabel(
  rate: number | null,
  formatRate: PercentageFormatter,
) {
  return rate === null ? "—" : formatRate(rate);
}

type ChartPoint = {
  key: string;
  value: number | null;
};

function RollingTrendChart({
  title,
  points,
  color,
  zeroRange,
  formatValue,
}: {
  title: string;
  points: ChartPoint[];
  color: string;
  zeroRange: number;
  formatValue: (value: number) => string;
}) {
  const values = points.flatMap((point) =>
    point.value === null ? [] : [point.value],
  );
  const latest = points.at(-1)?.value ?? null;
  const width = 520;
  const height = 190;
  const left = 54;
  const right = 12;
  const top = 16;
  const bottom = 32;
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const rawSpan = rawMax - rawMin;
  const domainPadding = rawSpan === 0 ? zeroRange : rawSpan * 0.08;
  const minValue = rawMin < 0 ? rawMin - domainPadding : 0;
  const maxValue = rawMax > 0 ? rawMax + domainPadding : domainPadding;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const xFor = (index: number) =>
    left +
    (points.length === 1
      ? plotWidth / 2
      : (index / (points.length - 1)) * plotWidth);
  const yFor = (value: number) =>
    top + ((maxValue - value) / (maxValue - minValue)) * plotHeight;

  const segments: string[][] = [];
  let segment: string[] = [];
  points.forEach((point, index) => {
    if (point.value === null) {
      if (segment.length > 0) segments.push(segment);
      segment = [];
      return;
    }
    segment.push(`${xFor(index)},${yFor(point.value)}`);
  });
  if (segment.length > 0) segments.push(segment);

  return (
    <article className="rounded-md border border-zinc-200 bg-white p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold text-zinc-900">{title}</h3>
        <p className="text-sm font-medium tabular-nums text-zinc-700">
          {latest === null ? "—" : formatValue(latest)}
        </p>
      </div>
      {values.length === 0 ? (
        <div className="flex min-h-44 items-center justify-center text-sm text-zinc-500">
          No periods with income yet
        </div>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-80"
            role="img"
            aria-label={`${title} rolling trend`}
          >
            {/* Axis furniture uses palette classes, not fixed hex, so it
                follows the theme like the surrounding card. */}
            <line
              x1={left}
              x2={width - right}
              y1={yFor(0)}
              y2={yFor(0)}
              className="stroke-zinc-400"
              strokeDasharray="4 4"
            />
            <text x="4" y={top + 4} fontSize="11" className="fill-zinc-500">
              {formatValue(maxValue)}
            </text>
            <text
              x="4"
              y={height - bottom}
              fontSize="11"
              className="fill-zinc-500"
            >
              {formatValue(minValue)}
            </text>
            {segments.map((linePoints, index) => (
              <polyline
                key={`${linePoints[0]}-${index}`}
                points={linePoints.join(" ")}
                fill="none"
                stroke={color}
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {points.map((point, index) => {
              if (point.value === null) return null;
              const isCurrent = index === points.length - 1;
              const negative = point.value < 0;
              return (
                <circle
                  key={point.key}
                  cx={xFor(index)}
                  cy={yFor(point.value)}
                  r={isCurrent ? 5 : 3.5}
                  fill={negative ? "#e11d48" : color}
                  // The latest point is marked in the foreground colour, so it
                  // stays legible when the theme flips; the series and negative
                  // colours are data colours and hold in both themes.
                  className={!negative && isCurrent ? "fill-zinc-900" : undefined}
                  // Hovering is handled by the bands below, which are a far
                  // bigger target than a 3.5px dot.
                  pointerEvents="none"
                />
              );
            })}
            {/* One full-height band per month, so the value appears from
                anywhere in that column rather than only from the dot itself.
                Drawn last so the bands sit above the line and markers. */}
            {points.map((point, index) => {
              const center = xFor(index);
              const bandWidth =
                points.length === 1 ? plotWidth : plotWidth / (points.length - 1);
              const start = Math.max(left, center - bandWidth / 2);
              const end = Math.min(width - right, center + bandWidth / 2);
              return (
                <g key={`hover-${point.key}`}>
                  {/* The band comes first so the halo can be its CSS sibling;
                      the halo never takes pointer events itself. */}
                  <rect
                    className="trend-band"
                    x={start}
                    y={top}
                    width={Math.max(end - start, 1)}
                    height={plotHeight}
                    fill="transparent"
                  >
                    <title>
                      {`${point.key}: ${
                        point.value === null
                          ? "Unavailable"
                          : formatValue(point.value)
                      }`}
                    </title>
                  </rect>
                  {point.value === null ? null : (
                    <circle
                      className="trend-halo"
                      cx={center}
                      cy={yFor(point.value)}
                      r={8}
                      fill={color}
                      pointerEvents="none"
                    />
                  )}
                </g>
              );
            })}
            {points.map((point, index) => {
              const showLabel =
                points.length <= 6 ||
                index === points.length - 1 ||
                (index % 2 === 0 && index !== points.length - 2);
              if (!showLabel) return null;
              return (
                <text
                  key={`label-${point.key}`}
                  x={xFor(index)}
                  y={height - 8}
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
                  {point.key}
                </text>
              );
            })}
          </svg>
          <ul className="sr-only">
            {points.map((point) => (
              <li key={`accessible-${point.key}`}>
                {point.key}: {point.value === null
                  ? "Unavailable"
                  : formatValue(point.value)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

export function SavingsRateSection({
  comparison,
  currentLabel,
  previousLabel,
  formatRate,
  formatPoints,
}: {
  comparison: SavingsRateComparison;
  currentLabel: string;
  previousLabel: string;
  formatRate: PercentageFormatter;
  formatPoints: PointsFormatter;
}) {
  return (
    <section className="rounded-md border border-zinc-200 bg-white p-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Savings rate</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Net savings divided by income. Periods without income are
            unavailable.
          </p>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <p className="text-3xl font-semibold tabular-nums text-zinc-900">
              {savingsRateLabel(comparison.current, formatRate)}
            </p>
            <p className="text-sm text-zinc-500">
              {currentLabel} · {previousLabel}:{" "}
              {savingsRateLabel(comparison.previous, formatRate)}
            </p>
          </div>
        </div>
        <div className="rounded bg-zinc-100 px-3 py-2 text-sm tabular-nums text-zinc-700">
          {comparison.change === null ? (
            "No prior comparison"
          ) : (
            <>{formatPoints(comparison.change)} percentage points</>
          )}
        </div>
      </div>
    </section>
  );
}

export function RollingTrendsSection({
  trend,
  trendMonths,
  rangeLinks,
  endingMonth,
  formatMoney,
  formatRate,
}: {
  trend: RollingTrendPoint[];
  trendMonths: number;
  rangeLinks: { months: number; href: string }[];
  endingMonth: string;
  formatMoney: CurrencyFormatter;
  formatRate: PercentageFormatter;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Rolling trends</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Monthly values ending {endingMonth}; gaps in savings rate indicate
            months without income.
          </p>
        </div>
        <div className="flex gap-1 rounded-md border border-zinc-200 bg-white p-1 text-sm">
          {rangeLinks.map((item) => (
            <Link
              key={item.months}
              href={item.href}
              aria-current={item.months === trendMonths ? "page" : undefined}
              className={
                item.months === trendMonths
                  ? "rounded bg-zinc-900 px-3 py-1.5 text-white"
                  : "rounded px-3 py-1.5 text-zinc-600 hover:bg-zinc-50"
              }
            >
              {item.months} months
            </Link>
          ))}
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <RollingTrendChart
          title="Income"
          points={trend.map((point) => ({
            key: point.key,
            value: point.income,
          }))}
          color="#059669"
          zeroRange={1}
          formatValue={formatMoney}
        />
        <RollingTrendChart
          title="Spending"
          points={trend.map((point) => ({
            key: point.key,
            value: point.spending,
          }))}
          color="#e11d48"
          zeroRange={1}
          formatValue={formatMoney}
        />
        <RollingTrendChart
          title="Net"
          points={trend.map((point) => ({
            key: point.key,
            value: point.net,
          }))}
          color="#2563eb"
          zeroRange={1}
          formatValue={formatMoney}
        />
        <RollingTrendChart
          title="Savings rate"
          points={trend.map((point) => ({
            key: point.key,
            value: point.savingsRate,
          }))}
          color="#7c3aed"
          zeroRange={0.1}
          formatValue={formatRate}
        />
      </div>
    </section>
  );
}
