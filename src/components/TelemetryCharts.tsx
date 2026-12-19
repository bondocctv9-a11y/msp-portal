"use client";

interface SnapshotPoint {
  label: string;
  rttMs: number;
  diskUsedPct: number;
  cameraActiveCount: number;
}

function SparkChart({
  title,
  unit,
  values,
  labels,
  stroke,
  threshold,
}: {
  title: string;
  unit: string;
  values: number[];
  labels: string[];
  stroke: string;
  threshold?: number;
}) {
  const width = 320;
  const height = 100;
  const padX = 8;
  const padY = 12;

  const maxVal = Math.max(
    1,
    threshold ?? 0,
    ...values
  );
  const minVal = 0;
  const span = Math.max(1, maxVal - minVal);

  const coords = values.map((v, i) => {
    const x =
      values.length <= 1
        ? width / 2
        : padX + (i / (values.length - 1)) * (width - padX * 2);
    const y = height - padY - ((v - minVal) / span) * (height - padY * 2);
    return { x, y, v };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const latest = values.length > 0 ? values[values.length - 1] : 0;
  const thresholdY =
    threshold !== undefined
      ? height - padY - ((threshold - minVal) / span) * (height - padY * 2)
      : null;

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--text-secondary)]">{title}</span>
        <span className="font-mono font-bold">
          {latest.toFixed(unit === "ms" ? 1 : 0)} {unit}
        </span>
      </div>

      {values.length === 0 ? (
        <div className="h-[100px] flex items-center justify-center text-[11px] text-[var(--text-muted)]">
          Belum ada data histori
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[100px] overflow-visible"
          role="img"
          aria-label={title}
        >
          {thresholdY !== null && (
            <line
              x1={padX}
              y1={thresholdY}
              x2={width - padX}
              y2={thresholdY}
              stroke="#f59e0b"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
          )}
          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke={stroke}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polyline}
            />
          )}
          {coords.map((c, idx) => (
            <circle key={idx} cx={c.x} cy={c.y} r="2.8" fill={stroke}>
              <title>{`${labels[idx] ?? ""}: ${c.v} ${unit}`}</title>
            </circle>
          ))}
        </svg>
      )}

      {labels.length > 0 && (
        <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)]">
          <span>{labels[0]}</span>
          <span>{labels[labels.length - 1]}</span>
        </div>
      )}
    </div>
  );
}

export function TelemetryCharts({
  points,
  targetCameraCount,
}: {
  points: SnapshotPoint[];
  targetCameraCount: number;
}) {
  const labels = points.map((p) => p.label);
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <SparkChart
        title="Tren RTT SIPGN"
        unit="ms"
        values={points.map((p) => p.rttMs)}
        labels={labels}
        stroke="#0ea5e9"
      />
      <SparkChart
        title="Penggunaan Disk Mini PC"
        unit="%"
        values={points.map((p) => p.diskUsedPct)}
        labels={labels}
        stroke="#8b5cf6"
        threshold={85}
      />
      <SparkChart
        title={`Kamera Aktif (Target ${targetCameraCount})`}
        unit="unit"
        values={points.map((p) => p.cameraActiveCount)}
        labels={labels}
        stroke="#10b981"
        threshold={targetCameraCount}
      />
    </div>
  );
}
