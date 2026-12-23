import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { mantineColorCss } from '@/lib/styleProps.ts';

export interface RingSection {
  value: number;
  color?: string;
  tooltip?: string;
}

export interface RingProgressProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  size?: number;
  thickness?: number;
  roundCaps?: boolean;
  trackColor?: string;
  rootColor?: string;
  sections?: RingSection[];
  label?: React.ReactNode;
  labelColor?: string;
  min?: number;
  max?: number;
  transitionDuration?: number;
  indeterminateDuration?: number;
  indeterminate?: boolean;
  styles?: Record<string, React.CSSProperties>;
  classNames?: Partial<Record<'root' | 'svg' | 'label' | 'track' | 'section', string>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  ariaLabel?: string;
}

const INDETERMINATE_ARC = 25;

const RingProgress = forwardRef<HTMLDivElement, RingProgressProps & { indeterminate?: boolean }>(
  ({ className, classNames, indeterminate = false, sections = [], size = 120, thickness = 14, roundCaps, trackColor, label, min, max, transitionDuration, style, ...rest }, ref) => {
    const { rootColor, labelColor, indeterminateDuration, styles, vars, mod, ariaLabel, ...domProps } = rest as RingProgressProps;
    void rootColor; void labelColor; void indeterminateDuration; void vars; void mod;

    const effectiveSections = indeterminate ? [{ value: INDETERMINATE_ARC, color: sections?.[0]?.color ?? 'blue' }] : sections;
    const total = effectiveSections.reduce((sum, section) => sum + section.value, 0);
    const radius = (size - thickness) / 2;
    const circumference = 2 * Math.PI * radius;
    const range = (max ?? 100) - (min ?? 0);

    let offsetAcc = 0;
    const arcs = effectiveSections.map((section, index) => {
      const fraction = range > 0 ? section.value / range : 0;
      const dash = Math.max(0, fraction * circumference);
      const arc = { ...section, dash, offset: -offsetAcc, key: index };
      offsetAcc += dash;
      return arc;
    });

    return (
      <div ref={ref} className={className} style={{ width: size, height: size, ...styles?.root, ...style }} {...domProps}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className={indeterminate ? `animate-ring-indeterminate ${classNames?.svg ?? ''}` : classNames?.svg}
          role={ariaLabel ? 'img' : undefined}
          aria-label={ariaLabel}
        >
          <circle cx={size / 2} cy={size / 2} r={radius} fill='none' stroke={trackColor ? mantineColorCss(trackColor) : 'var(--secondary)'} strokeWidth={thickness} className={classNames?.track} />
          {arcs.map((arc) =>
            arc.dash > 0 ? (
              <circle
                key={arc.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill='none'
                stroke={mantineColorCss(arc.color)}
                strokeWidth={thickness}
                strokeLinecap={roundCaps ? 'round' : 'butt'}
                strokeDasharray={`${arc.dash} ${circumference - arc.dash}`}
                strokeDashoffset={arc.offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{ transition: transitionDuration ? `stroke-dasharray ${transitionDuration}ms ease, stroke-dashoffset ${transitionDuration}ms ease` : undefined }}
                className={classNames?.section}
              >
                {arc.tooltip ? <title>{arc.tooltip}</title> : null}
              </circle>
            ) : null,
          )}
        </svg>
        {label !== undefined && label !== null && (
          <div className={classNames?.label} style={{ marginTop: -size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', pointerEvents: 'none' }}>
            {label}
          </div>
        )}
        <span className='hidden'>{total}</span>
      </div>
    );
  },
);

export default makeComponentHookable(RingProgress);
