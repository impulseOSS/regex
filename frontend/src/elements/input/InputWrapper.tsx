import { CSSProperties, ReactNode, forwardRef, useId } from 'react';
import { Label } from '@/components/ui/label.tsx';
import { cn } from '@/lib/utils.ts';
import { MantineSpacing, SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export type InputClassNames = Partial<
  Record<'root' | 'wrapper' | 'input' | 'label' | 'description' | 'error' | 'section' | 'sections', string>
>;
export type InputStyles = Partial<Record<'root' | 'wrapper' | 'input' | 'label' | 'description' | 'error' | 'section', CSSProperties>>;

export interface CommonInputProps extends SpacingProps {
  label?: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  withAsterisk?: boolean;
  required?: boolean;
  labelProps?: Record<string, unknown>;
  descriptionProps?: Record<string, unknown>;
  errorProps?: Record<string, unknown>;
  wrapperProps?: Record<string, unknown>;
  classNames?: InputClassNames;
  styles?: InputStyles;
  size?: string;
  radius?: string | number;
  maw?: MantineSpacing | string;
  miw?: MantineSpacing | string;
  w?: MantineSpacing | string;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
  inputWrapperOrder?: string[];
}

/** Split common wrapper props from DOM props. */
export function splitCommonInputProps<T extends CommonInputProps>(props: T) {
  const {
    label, description, error, withAsterisk, required, labelProps, descriptionProps, errorProps, wrapperProps,
    classNames, styles, size, radius, inputWrapperOrder, m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap,
    maw, miw, w,
    ...domProps
  } = props;
  void inputWrapperOrder;
  return {
    label, description, error, withAsterisk, required, labelProps, descriptionProps, errorProps, wrapperProps,
    classNames, stylesGroup: styles, size, radius,
    spacing: { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap },
    widthProps: { maw, miw, w },
    domProps: domProps as Omit<T, keyof CommonInputProps>,
  };
}

export function useGeneratedId(id?: string) {
  const generated = useId();
  return id ?? generated.replace(/[:]/g, '');
}

export function inputSizeClass(size?: string): string {
  switch (size) {
    case 'xs':
      return 'h-8 px-2 text-xs';
    case 'sm':
      return 'h-9 text-sm';
    case 'lg':
      return 'h-11 text-base';
    case 'xl':
      return 'h-12 text-base';
    default:
      return '';
  }
}

interface InputWrapperProps extends CommonInputProps {
  inputId?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export function InputWrapper({
  label, description, error, withAsterisk, required, labelProps, descriptionProps, errorProps, wrapperProps,
  classNames, styles, size, radius, maw, miw, w, id, inputId, className, style, children,
  m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap,
}: InputWrapperProps) {
  void size; void radius;
  const generatedInputId = useId().replace(/[:]/g, '');
  const resolvedInputId = inputId ?? id ?? generatedInputId;
  const errorText = typeof error === 'string' ? error : undefined;
  const hideDescription = description !== undefined && description === error;
  const widthStyle: CSSProperties = {
    maxWidth: maw as string | undefined,
    minWidth: miw as string | undefined,
    width: w as string | undefined,
  };

  return (
    <div
      className={cn('flex flex-col gap-1.5', className, classNames?.root)}
      style={{
        ...widthStyle,
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap }),
        ...styles?.root,
        ...style,
      }}
      {...wrapperProps}
    >
      {label !== undefined && label !== null && label !== '' && (
        <Label
          htmlFor={resolvedInputId}
          className={cn(classNames?.label)}
          style={styles?.label}
          {...(labelProps as object)}
        >
          {label}
          {(withAsterisk || required) && (
            <span className='text-destructive' aria-hidden>
              {' '}
              *
            </span>
          )}
        </Label>
      )}
      {description !== undefined && description !== null && description !== '' && !hideDescription && (
        <div
          id={`${resolvedInputId}-description`}
          className={cn('text-xs leading-snug text-muted-foreground', classNames?.description)}
          style={styles?.description}
          {...(descriptionProps as object)}
        >
          {description}
        </div>
      )}
      {children}
      {errorText ? (
        <div
          id={`${resolvedInputId}-error`}
          role='alert'
          className={cn('text-xs leading-snug text-destructive', classNames?.error)}
          style={styles?.error}
          {...(errorProps as object)}
        >
          {errorText}
        </div>
      ) : null}
    </div>
  );
}

export function errorAriaProps(inputId: string, error: ReactNode, description: ReactNode) {
  const describedBy: string[] = [];
  if (typeof error === 'string' && error) describedBy.push(`${inputId}-error`);
  if (description && description !== error) describedBy.push(`${inputId}-description`);
  return {
    'aria-invalid': error !== undefined && error !== false && error !== null ? true : undefined,
    'aria-describedby': describedBy.length ? describedBy.join(' ') : undefined,
  };
}

/* ---------------- Mantine `Input` compound compat ---------------- */

const InputLabel = forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }>(
  ({ className, required, children, ...rest }, ref) => (
    <label
      ref={ref}
      className={cn('text-sm leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70', className)}
      {...rest}
    >
      {children}
      {required && (
        <span className='text-destructive' aria-hidden>
          {' '}
          *
        </span>
      )}
    </label>
  ),
);

const InputDescription = forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...rest }, ref) => <p ref={ref} className={cn('text-sm text-muted-foreground', className)} {...rest} />,
);

const InputError = forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...rest }, ref) => <p ref={ref} role='alert' className={cn('text-sm text-destructive', className)} {...rest} />,
);

/** Mantine `Input` compound stand-in (`Input.Label`/`Input.Description`/`Input.Error`/`Input.Wrapper`). */
export const Input = Object.assign(InputWrapper, {
  Wrapper: InputWrapper,
  Label: InputLabel,
  Description: InputDescription,
  Error: InputError,
});
