import { cloneElement, CSSProperties, isValidElement, ReactElement, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils.ts';
import { mantineColorCss } from '@/lib/styleProps.ts';

export interface TreemapNode {
  name?: string;
  value?: number;
  color?: string;
  children?: TreemapNode[];
  [key: string]: unknown;
}

export interface TreemapProps {
  data?: TreemapNode[];
  height?: number;
  width?: number;
  withTooltip?: boolean;
  treemapProps?: {
    content?: ReactElement;
    isAnimationActive?: boolean;
    [key: string]: unknown;
  };
  className?: string;
  style?: CSSProperties;
}

interface LayoutNode extends TreemapNode {
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function valueOf(node: TreemapNode): number {
  if (typeof node.value === 'number' && Number.isFinite(node.value) && node.value > 0) return node.value;
  if (node.children) return node.children.reduce((sum, child) => sum + valueOf(child), 0);
  return 0;
}

function worst(areas: number[], side: number): number {
  if (areas.length === 0 || side === 0) return Infinity;
  const sum = areas.reduce((a, b) => a + b, 0);
  if (sum === 0) return Infinity;
  const sq = sum * sum;
  const sideSq = side * side;
  return Math.max((sideSq * Math.max(...areas)) / sq, sq / (sideSq * Math.min(...areas)));
}

function layoutRow(row: LayoutNode[], areas: number[], rect: Rect) {
  const sum = areas.reduce((a, b) => a + b, 0);
  if (sum === 0) return;
  if (rect.w >= rect.h) {
    const colW = sum / rect.h;
    if (colW === 0) return;
    let cy = rect.y;
    row.forEach((node, i) => {
      const nh = areas[i] / colW;
      node.x = rect.x;
      node.y = cy;
      node.width = colW;
      node.height = nh;
      cy += nh;
    });
    rect.x += colW;
    rect.w -= colW;
  } else {
    const rowH = sum / rect.w;
    if (rowH === 0) return;
    let cx = rect.x;
    row.forEach((node, i) => {
      const nw = areas[i] / rowH;
      node.x = cx;
      node.y = rect.y;
      node.width = nw;
      node.height = rowH;
      cx += nw;
    });
    rect.y += rowH;
    rect.h -= rowH;
  }
}

/** Squarified treemap layout (Bruls, Huizing & van Wijk). Assigns x/y/width/height in place. */
function squarify(nodes: LayoutNode[], x: number, y: number, w: number, h: number) {
  const items = nodes.filter((node) => valueOf(node) > 0);
  const total = items.reduce((sum, node) => sum + valueOf(node), 0);
  if (total === 0 || w === 0 || h === 0) {
    for (const node of items) {
      node.x = x;
      node.y = y;
      node.width = 0;
      node.height = 0;
    }
    return;
  }

  const scale = (w * h) / total;
  const sorted = [...items].sort((a, b) => valueOf(b) - valueOf(a));
  const rect: Rect = { x, y, w, h };
  let row: LayoutNode[] = [];
  let rowAreas: number[] = [];

  const flush = () => {
    layoutRow(row, rowAreas, rect);
    row = [];
    rowAreas = [];
  };

  for (const node of sorted) {
    const area = valueOf(node) * scale;
    if (row.length === 0) {
      row.push(node);
      rowAreas.push(area);
      continue;
    }
    const side = Math.min(rect.w, rect.h);
    if (worst([...rowAreas, area], side) <= worst(rowAreas, side)) {
      row.push(node);
      rowAreas.push(area);
    } else {
      flush();
      row.push(node);
      rowAreas.push(area);
    }
  }
  flush();
}

function layoutNodes(nodes: TreemapNode[], x: number, y: number, w: number, h: number, depth: number): LayoutNode[] {
  const layout: LayoutNode[] = nodes.map((node) => ({ ...node, x: 0, y: 0, width: 0, height: 0, depth }));
  squarify(layout, x, y, w, h);

  const result: LayoutNode[] = [];
  for (const node of layout) {
    result.push(node);
    if (node.children && node.children.length > 0 && node.width > 0 && node.height > 0) {
      result.push(...layoutNodes(node.children, node.x, node.y, node.width, node.height, depth + 1));
    }
  }
  return result;
}

function DefaultTreemapCell(node: LayoutNode) {
  if (node.width === 0 || node.height === 0) return null;
  const label = node.name ?? '';
  return (
    <g>
      <title>{label}</title>
      <rect
        x={node.x}
        y={node.y}
        width={node.width}
        height={node.height}
        style={{ fill: node.color ? mantineColorCss(node.color) : 'var(--primary)' }}
        stroke='var(--background)'
        strokeWidth={2}
      />
      {node.width > 48 && node.height > 22 && (
        <text x={node.x + 6} y={node.y + 16} fontSize={11} fill='white'>
          {label}
        </text>
      )}
    </g>
  );
}

export default function Treemap({ data = [], height = 400, width, withTooltip: _withTooltip, treemapProps, className, style }: TreemapProps) {
  void _withTooltip;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState(0);

  useLayoutEffect(() => {
    if (width !== undefined) return;
    const element = containerRef.current;
    if (!element) return;
    const update = () => setMeasuredWidth(element.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width]);

  const resolvedWidth = width ?? measuredWidth;
  const content = treemapProps?.content;
  const nodes = resolvedWidth > 0 ? layoutNodes(data, 0, 0, resolvedWidth, height, 1) : [];

  return (
    <div ref={containerRef} className={cn('w-full', className)} style={style}>
      {resolvedWidth > 0 && (
        <svg width={resolvedWidth} height={height} className='block' role='img'>
          {nodes.map((node, index) => {
            const { children: _children, ...nodeProps } = node;
            void _children;
            if (isValidElement(content)) {
              return cloneElement(content as ReactElement<Record<string, unknown>>, {
                key: `${node.name ?? 'node'}-${index}`,
                ...nodeProps,
              } as Record<string, unknown>);
            }
            return <DefaultTreemapCell key={`${node.name ?? 'node'}-${index}`} {...node} />;
          })}
        </svg>
      )}
    </div>
  );
}
