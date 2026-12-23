import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { mantineColorCss } from '@/lib/styleProps.ts';

export interface SemiCircleProgressProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  value?: number;
  size?: string | number;
  thickness?: number;
  filledSegmentColor?: string;
  emptySegmentColor?: string;
  label?: React.ReactNode;
  labelPosition?: 'center' | 'right' | 'left' | 'bottom';
  transitionDuration?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  min?: number;
  max?: number;
  styles?: Record<string, React.CSSProperties>;
  classNames?: Partial<Record<'root' | 'label' | 'svg' | 'track' | 'filledSegment' | 'emptySegment', string>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const SemiCircleProgress = forwardRef<HTMLDivElement, SemiCircleProgressProps>(
  (
    {
      className, value = 0, size = 120, thickness = 12, filledSegmentColor = 'blue', emptySegmentColor, label, labelPosition = 'center',
      transitionDuration = 100, strokeLinecap = 'round', min = 0, max = 100, styles, classNames, vars, mod, style, ...rest
    },
    ref,
  ) => {
    void vars; void mod;
    const numericSize = typeof size === 'number' ? size : 120;
    const width = numericSize;
    const height = numericSize / 2 + thickness;
    const radius = (numericSize - thickness) / 2;
    const centerX = numericSize / 2;
    const centerY = numericSize / 2;
    const arcLength = Math.PI * radius;
    const clamped = Math.min(max, Math.max(min, value));
    const fraction = max > min ? (clamped - min) / (max - min) : 0;
    const filledLength = fraction * arcLength;

    const labelElement = label !== undefined && label !== null ? (
      <div
        className={classNames?.label}
        style={{
          position: labelPosition === 'center' ? 'absolute' : undefined,
          insetInline: labelPosition === 'center' ? 0 : undefined,
          bottom: labelPosition === 'center' ? 0 : undefined,
          textAlign: labelPosition === 'right' ? 'right' : labelPosition === 'left' ? 'left' : 'center',
          fontSize: '0.8rem',
          ...styles?.label,
        }}
      >
        {label}
      </div>
    ) : null;

    return (
      <div ref={ref} className={className} style={{ width, position: 'relative', ...styles?.root, ...style }} {...(rest as object)}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={classNames?.svg} role='progressbar' aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(clamped)}>
          <path
            d={`M ${centerX - radius} ${centerY} A ${radius} ${radius} 0 0 1 ${centerX + radius} ${centerY}`}
            fill='none'
            stroke={emptySegmentColor ? mantineColorCss(emptySegmentColor) : 'var(--secondary)'}
            strokeWidth={thickness}
            strokeLinecap={strokeLinecap}
            className={classNames?.emptySegment}
          />
          <path
            d={`M ${centerX - radius} ${centerY} A ${radius} ${radius} 0 0 1 ${centerX + radius} ${centerY}`}
            fill='none'
            stroke={mantineColorCss(filledSegmentColor)}
            strokeWidth={thickness}
            strokeLinecap={strokeLinecap}
            strokeDasharray={`${filledLength} ${arcLength - filledLength}`}
            style={{ transition: `stroke-dasharray ${transitionDuration}ms ease` }}
            className={classNames?.filledSegment}
          />
        </svg>
        {labelPosition === 'center' ? labelElement : null}
        {labelPosition !== 'center' && labelElement}
      </div>
    );
  },
);

export default makeComponentHookable(SemiCircleProgress);
