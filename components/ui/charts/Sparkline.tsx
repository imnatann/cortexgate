import styles from "./charts.module.css";

interface SparklineProps {
  points: number[];
  ariaLabel: string;
  height?: number;
  endDot?: boolean;
}

const WIDTH = 120;

export default function Sparkline({
  points,
  ariaLabel,
  height = 36,
  endDot = true,
}: SparklineProps) {
  const clean = points.filter((value) => Number.isFinite(value));

  if (clean.length < 2) {
    return (
      <div
        className={styles.empty}
        style={{ height }}
        role="img"
        aria-label={`${ariaLabel}: not enough data`}
      >
        <span aria-hidden="true">No data</span>
      </div>
    );
  }

  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const stepX = WIDTH / (clean.length - 1);
  const pad = 3;

  const coords = clean.map((value, index) => {
    const x = index * stepX;
    const y = height - pad - ((value - min) / span) * (height - pad * 2);
    return { x, y };
  });

  const line = coords
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
  const last = coords[coords.length - 1];

  return (
    <div className={styles.chart} style={{ height }}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${WIDTH} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={ariaLabel}
        style={{ height }}
      >
        <path className={styles.sparkLine} d={line} />
        {endDot ? (
          <g>
            <path
              className={styles.endDotRing}
              d={`M${last.x.toFixed(2)} ${last.y.toFixed(2)} l0 0`}
              strokeWidth={7}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <path
              className={styles.endDot}
              d={`M${last.x.toFixed(2)} ${last.y.toFixed(2)} l0 0`}
              strokeWidth={4}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
