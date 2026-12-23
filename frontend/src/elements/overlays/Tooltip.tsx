import classNames from 'classnames';
import { Children, cloneElement, forwardRef, isValidElement, ReactNode } from 'react';
import { Tooltip as ReuiTooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip.tsx';
import { makeComponentHookable } from 'shared';
import { mantineColorCss, radiusCss } from '@/lib/styleProps.ts';

export interface TooltipProps {
  label?: ReactNode;
  position?: string;
  offset?: number | string;
  withArrow?: boolean;
  arrowPosition?: string;
  arrowSize?: number;
  color?: string;
  radius?: string | number;
  multiline?: boolean;
  maw?: string | number;
  miw?: string | number;
  w?: string | number;
  className?: string;
  classNames?: Partial<Record<'tooltip' | 'arrow' | 'popper' | 'floating', string>>;
  styles?: Partial<Record<'tooltip' | 'arrow', React.CSSProperties>>;
  disabled?: boolean;
  opened?: boolean;
  defaultOpened?: boolean;
  onOpen?: () => void;
  onClose?: () => void;
  events?: { hover?: boolean; focus?: boolean; touch?: boolean };
  openDelay?: number;
  closeDelay?: number;
  zIndex?: number;
  withinPortal?: boolean;
  keepMounted?: boolean;
  transitionProps?: Record<string, unknown>;
  id?: string;
  role?: string;
  children?: ReactNode;
  innerClassName?: string;
  unwrapped?: boolean;
}

type LabelableProps = { 'aria-label'?: string; children?: ReactNode };

const hasTextContent = (node: ReactNode) =>
  Children.toArray(node).some((child) => typeof child === 'string' || typeof child === 'number');

// mantine names the wrapper span, not the trigger, so icon-only triggers would have no accessible name
const withAccessibleName = (children: ReactNode, label: TooltipProps['label']) => {
  if (typeof label !== 'string' || !isValidElement<LabelableProps>(children)) return children;
  if (children.props['aria-label'] || hasTextContent(children.props.children)) return children;

  return cloneElement(children, { 'aria-label': label });
};

function placement(position?: string): { side: 'top' | 'bottom' | 'left' | 'right'; align: 'start' | 'center' | 'end' } {
  const [sidePart, alignPart] = (position ?? 'top').split('-');
  const side = (['top', 'bottom', 'left', 'right'].includes(sidePart) ? sidePart : 'top') as 'top' | 'bottom' | 'left' | 'right';
  const align = (alignPart === 'start' ? 'start' : alignPart === 'end' ? 'end' : 'center') as 'start' | 'center' | 'end';
  return { side, align };
}

const Tooltip = forwardRef<HTMLSpanElement, TooltipProps>(
  ({ children, className, innerClassName, unwrapped, label, disabled, opened, position, offset, color, radius, multiline, maw, miw, w, withArrow, classNames, styles, ...rest }, ref) => {
    void withArrow; void rest;
    const accessibleChild = withAccessibleName(children, label);

    if (disabled || label === undefined || label === null || label === '') {
      if (unwrapped) return <>{accessibleChild}</>;
      return <span ref={ref} className={classNames?.tooltip === undefined ? className : className}>{accessibleChild}</span>;
    }

    const { side, align } = placement(position);
    const triggerChild = unwrapped ? (
      accessibleChild
    ) : (
      <span ref={ref} className={classNamesLocal(innerClassName, 'inline-block')}>
        {accessibleChild}
      </span>
    );

    return (
      <ReuiTooltip open={opened} delayDuration={0}>
        <TooltipTrigger asChild>{triggerChild as React.ReactElement}</TooltipTrigger>
        <TooltipContent
          side={side}
          align={align}
          sideOffset={typeof offset === 'number' ? offset : 4}
          className={classNames?.tooltip}
          style={{
            maxWidth: maw ?? (multiline ? 280 : undefined),
            minWidth: miw,
            width: w,
            borderRadius: radiusCss(radius),
            backgroundColor: color ? mantineColorCss(color) : undefined,
            color: color ? '#fff' : undefined,
            ...(multiline ? { whiteSpace: 'normal' as const, textAlign: 'center' as const } : {}),
            ...styles?.tooltip,
          }}
        >
          {label}
        </TooltipContent>
      </ReuiTooltip>
    );
  },
);

function classNamesLocal(...values: Array<string | undefined>) {
  return classNames(...values);
}

export default makeComponentHookable(Tooltip);
