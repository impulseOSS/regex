import { faArrowUp } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { makeComponentHookable } from 'shared';
import { HistoryChartProps, historyChartCeiling, historyChartSeriesColor } from '@/lib/chart.ts';
import { formatDateTime } from '@/lib/format/time.ts';
import { mantineColorCss } from '@/lib/styleProps.ts';
import { useChartSync } from '@/providers/contexts/chartSyncContext.ts';
import { useTranslations } from '@/providers/TranslationProvider.tsx';

const X_TICKS = 5;
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;
const MIN_SELECTION_PX = 5;
const MARGIN = { top: 10, right: 10, bottom: 26, left: 72 };

type Pt = [number, number];

function smoothLinePath(points: Pt[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`;
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d;
}

function stepLinePath(points: Pt[]): string {
  if (points.length === 0) return '';
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i][0].toFixed(2)} ${points[i - 1][1].toFixed(2)} L ${points[i][0].toFixed(2)} ${points[i][1].toFixed(2)}`;
  }
  return d;
}

function segmentsOf(points: Array<Pt | null>): Pt[][] {
  const segments: Pt[][] = [];
  let current: Pt[] = [];
  for (const point of points) {
    if (point) current.push(point);
    else if (current.length) { segments.push(current); current = []; }
  }
  if (current.length) segments.push(current);
  return segments;
}

function HistoryChart({
  data,
  domain,
  series,
  format,
  scale = 'decimal',
  min = 0,
  height = 210,
  syncId,
  onSelectRange,
}: HistoryChartProps) {
  void syncId;
  const { t, language } = useTranslations();
  const sync = useChartSync();
  const [start, end] = domain;
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [selection, setSelection] = useState<{ from: number; to: number } | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!selection) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelection(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [selection !== null]);

  const lines = useMemo(() => {
    const plotted = series.filter((entry) => !entry.limit);

    return series.map((entry) => ({
      name: entry.key,
      label: entry.label,
      color: historyChartSeriesColor(entry, plotted.indexOf(entry)),
      strokeDasharray: entry.dash ?? (entry.limit ? '4 3' : undefined),
      step: Boolean(entry.limit),
      fill: entry.fill !== false && !entry.limit,
    }));
  }, [series]);

  const { ceiling, limit } = historyChartCeiling(data, series, scale, min);
  const isolated = (key: string, index: number) =>
    typeof data[index]?.[key] === 'number' &&
    typeof data[index - 1]?.[key] !== 'number' &&
    typeof data[index + 1]?.[key] !== 'number';
  const sparse = new Set(
    series.filter((entry) => data.some((_, index) => isolated(entry.key, index))).map((entry) => entry.key),
  );
  const ticks = Array.from({ length: X_TICKS }, (_, i) => start + ((end - start) * i) / (X_TICKS - 1));
  const yTicks = [0, ceiling / 2, ceiling];
  const formatTick = (value: number) =>
    new Date(value).toLocaleString(
      language,
      end - start <= TWO_DAYS ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' },
    );

  const plotWidth = Math.max(width - MARGIN.left - MARGIN.right, 0);
  const plotHeight = Math.max(height - MARGIN.top - MARGIN.bottom, 0);
  const xFor = (time: number) => MARGIN.left + ((time - start) / Math.max(end - start, 1)) * plotWidth;
  const yFor = (value: number) => MARGIN.top + (1 - value / Math.max(ceiling, 1)) * plotHeight;
  const timeForX = (x: number) => start + ((x - MARGIN.left) / Math.max(plotWidth, 1)) * (end - start);

  const hoveredRow =
    hoverIndex !== null && data[hoverIndex] ? { index: hoverIndex, row: data[hoverIndex] } : null;
  const syncedTime = hoverIndex === null ? (sync?.at ?? null) : null;
  const syncedRow =
    syncedTime !== null && syncedTime >= start && syncedTime <= end
      ? data.reduce<{ index: number; row: (typeof data)[number]; distance: number } | null>((best, row, index) => {
          const time = typeof row.t === 'number' ? (row.t as number) : null;
          if (time === null) return best;
          const distance = Math.abs(time - syncedTime);
          return !best || distance < best.distance ? { index, row, distance } : best;
        }, null)
      : null;

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (selection) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const time = timeForX(event.clientX - bounds.left);
    let bestIndex: number | null = null;
    let bestDistance = Infinity;
    data.forEach((row, index) => {
      const rowTime = typeof row.t === 'number' ? (row.t as number) : null;
      if (rowTime === null) return;
      const distance = Math.abs(rowTime - time);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    setHoverIndex(bestIndex);
    if (bestIndex !== null && typeof data[bestIndex].t === 'number') sync?.setAt(data[bestIndex].t as number);
  };

  const onPointerLeave = () => {
    setHoverIndex(null);
    sync?.setAt(null);
  };

  const selectionX0 = selection ? xFor(Math.min(selection.from, selection.to)) : 0;
  const selectionX1 = selection ? xFor(Math.max(selection.from, selection.to)) : 0;

  const tooltipLeft = (() => {
    if (!hoveredRow || typeof hoveredRow.row.t !== 'number') return 0;
    const x = xFor(hoveredRow.row.t as number);
    return x > MARGIN.left + plotWidth * 0.6 ? Math.max(x - 190, MARGIN.left) : x + 12;
  })();

  return (
    <div ref={containerRef} className='relative touch-pan-y'>
      {limit !== null && limit > ceiling && (
        <span className='pointer-events-none absolute top-0 right-1 z-10 whitespace-nowrap text-[10px] text-muted-foreground tabular-nums'>
          <FontAwesomeIcon icon={faArrowUp} className='mr-1' />
          {t('common.stat.limit', { limit: format(limit) })}
        </span>
      )}
      {width > 0 && (
        <svg
          width={width}
          height={height}
          className='block cursor-crosshair'
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          onPointerDown={(event) => {
            if (!onSelectRange || event.pointerType === 'touch' || event.button !== 0) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            const time = timeForX(event.clientX - bounds.left);
            event.currentTarget.setPointerCapture(event.pointerId);
            setSelection({ from: time, to: time });
          }}
          onPointerUp={(event) => {
            if (!selection || !onSelectRange) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            const endTime = timeForX(event.clientX - bounds.left);
            const widthPx = Math.abs(xFor(endTime) - xFor(selection.from));
            const [a, b] = [selection.from, endTime].sort((x, y) => x - y);
            setSelection(null);
            if (widthPx >= MIN_SELECTION_PX) onSelectRange(Math.round(a), Math.round(b));
          }}
          onLostPointerCapture={() => setSelection(null)}
        >
          <defs>
            {lines.map((entry) => (
              <linearGradient key={entry.name} id={`history-grad-${entry.name}`} x1='0' y1='0' x2='0' y2='1'>
                <stop offset='0%' stopColor={mantineColorCss(entry.color)} stopOpacity={0.25} />
                <stop offset='100%' stopColor={mantineColorCss(entry.color)} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>

          {/* horizontal grid + y labels */}
          {yTicks.map((tick) => (
            <g key={`y-${tick}`}>
              <line x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={yFor(tick)} y2={yFor(tick)} stroke='var(--border)' strokeOpacity={0.7} />
              <text x={MARGIN.left - 8} y={yFor(tick)} textAnchor='end' dominantBaseline='middle' fontSize={11} fill='var(--muted-foreground)'>
                {format(tick)}
              </text>
            </g>
          ))}

          {/* vertical grid + x labels */}
          {ticks.map((tick) => (
            <g key={`x-${tick}`}>
              <line x1={xFor(tick)} x2={xFor(tick)} y1={MARGIN.top} y2={MARGIN.top + plotHeight} stroke='var(--border)' strokeOpacity={0.45} />
              <text x={xFor(tick)} y={height - 6} textAnchor='middle' fontSize={11} fill='var(--muted-foreground)'>
                {formatTick(tick)}
              </text>
            </g>
          ))}

          {/* series */}
          {lines.map((entry) => {
            const points: Array<Pt | null> = data.map((row) => {
              const value = row[entry.name];
              return typeof value === 'number' && typeof row.t === 'number'
                ? ([xFor(row.t as number), yFor(value)] as Pt)
                : null;
            });
            const segs = segmentsOf(points);
            const color = mantineColorCss(entry.color);
            return (
              <g key={entry.name}>
                {segs.map((seg, segIndex) => {
                  const line = entry.step ? stepLinePath(seg) : smoothLinePath(seg);
                  const area =
                    entry.fill && seg.length > 1
                      ? `${line} L ${seg[seg.length - 1][0].toFixed(2)} ${yFor(0).toFixed(2)} L ${seg[0][0].toFixed(2)} ${yFor(0).toFixed(2)} Z`
                      : '';
                  return (
                    <g key={segIndex}>
                      {area && <path d={area} fill={`url(#history-grad-${entry.name})`} stroke='none' />}
                      {line && (
                        <path
                          d={line}
                          fill='none'
                          stroke={color}
                          strokeWidth={2}
                          strokeDasharray={entry.strokeDasharray}
                        />
                      )}
                    </g>
                  );
                })}
                {sparse.has(entry.name) &&
                  data.map((row, index) => {
                    const value = row[entry.name];
                    if (typeof value !== 'number' || typeof row.t !== 'number' || !isolated(entry.name, index)) return null;
                    return <circle key={index} cx={xFor(row.t as number)} cy={yFor(value)} r={2.5} fill={color} />;
                  })}
              </g>
            );
          })}

          {/* synced marker */}
          {syncedRow && typeof syncedRow.row.t === 'number' && (
            <g>
              <line
                x1={xFor(syncedRow.row.t as number)}
                x2={xFor(syncedRow.row.t as number)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke='var(--muted-foreground)'
                strokeDasharray='3 3'
                strokeOpacity={0.6}
              />
              {lines.map((entry) => {
                const value = syncedRow.row[entry.name];
                return typeof value === 'number' ? (
                  <circle
                    key={entry.name}
                    cx={xFor(syncedRow.row.t as number)}
                    cy={yFor(value)}
                    r={3}
                    fill={mantineColorCss(entry.color)}
                    stroke='var(--background)'
                    strokeWidth={1.5}
                  />
                ) : null;
              })}
            </g>
          )}

          {/* hover marker */}
          {hoveredRow && typeof hoveredRow.row.t === 'number' && (
            <g>
              <line
                x1={xFor(hoveredRow.row.t as number)}
                x2={xFor(hoveredRow.row.t as number)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke='var(--muted-foreground)'
                strokeDasharray='3 3'
                strokeOpacity={0.6}
              />
              {lines.map((entry) => {
                const value = hoveredRow.row[entry.name];
                return typeof value === 'number' ? (
                  <circle
                    key={entry.name}
                    cx={xFor(hoveredRow.row.t as number)}
                    cy={yFor(value)}
                    r={3.5}
                    fill={mantineColorCss(entry.color)}
                    stroke='var(--background)'
                    strokeWidth={1.5}
                  />
                ) : null;
              })}
            </g>
          )}

          {selection && (
            <rect
              x={selectionX0}
              y={MARGIN.top}
              width={Math.max(selectionX1 - selectionX0, 0)}
              height={plotHeight}
              fill='var(--primary)'
              fillOpacity={0.15}
              pointerEvents='none'
            />
          )}
        </svg>
      )}

      {hoveredRow && typeof hoveredRow.row.t === 'number' && (
        <div
          className='pointer-events-none absolute z-10 rounded-md border border-border bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-md'
          style={{ left: tooltipLeft, top: MARGIN.top + 4 }}
        >
          <div className='mb-1 font-medium text-muted-foreground'>{formatDateTime(hoveredRow.row.t as number)}</div>
          <div className='flex flex-col gap-0.5'>
            {lines.map((entry) => {
              const value = hoveredRow.row[entry.name];
              if (typeof value !== 'number') return null;
              return (
                <div key={entry.name} className='flex items-center gap-1.5 whitespace-nowrap'>
                  <span className='size-2 shrink-0 rounded-full' style={{ backgroundColor: mantineColorCss(entry.color) }} />
                  <span className='text-muted-foreground'>{entry.label}</span>
                  <span className='ml-auto pl-2 font-medium tabular-nums'>{format(value)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default makeComponentHookable(HistoryChart);
