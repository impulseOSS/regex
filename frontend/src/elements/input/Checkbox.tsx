import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Checkbox as ReuiCheckbox } from '@/components/ui/checkbox.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { ElementVariant, colorVariantClasses, radiusCss } from '@/lib/styleProps.ts';
import { CommonInputProps, InputWrapper } from './InputWrapper.tsx';

/**
 * Mantine-compatible onChange: handlers receive an event-like object whose
 * `target.checked` reflects the new state (Radix reports a boolean instead).
 */
export type CheckboxChangeEvent = React.ChangeEvent<HTMLInputElement>;

export interface CheckboxProps extends Omit<CommonInputProps, 'size'>, Omit<ComponentPropsWithoutRef<'input'>, keyof CommonInputProps | 'size' | 'type' | 'color' | 'onChange' | 'defaultChecked'> {
  checked?: boolean;
  defaultChecked?: boolean;
  indeterminate?: boolean;
  onChange?(event: CheckboxChangeEvent): void;
  color?: string;
  variant?: ElementVariant;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | (string & {});
  radius?: string | number;
  wrapperPosition?: 'left' | 'right';
  labelPosition?: 'left' | 'right';
  icon?: React.ReactNode;
  id?: string;
}

const sizeClasses: Record<string, string> = {
  xs: 'size-3.5 [&_svg]:size-2.5',
  sm: 'size-4 [&_svg]:size-3',
  md: 'size-4 [&_svg]:size-3.5',
  lg: 'size-5 [&_svg]:size-4',
  xl: 'size-6 [&_svg]:size-4.5',
};

const Checkbox = forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ checked, defaultChecked, indeterminate, onChange, label, description, error, color, variant, size = 'md', radius, wrapperPosition, labelPosition, icon, className, classNames, styles, id, disabled, ...rest }, ref) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt: _pt, pr, pb, pl, gap: _gap, rowGap: _rowGap, columnGap: _columnGap, withAsterisk, required, wrapperProps: _wrapperProps, labelProps, descriptionProps, errorProps, maw, miw, w, h: _h, mih: _mih, mah: _mah, ...domProps } = rest as CheckboxProps;
    void _pt;
    const position = labelPosition ?? (wrapperPosition === 'left' ? 'left' : 'right');
    const hasLabelArea = label !== undefined && label !== null && label !== '';

    const checkbox = (
      <ReuiCheckbox
        ref={ref as React.Ref<HTMLButtonElement>}
        id={id}
        checked={indeterminate ? 'indeterminate' : checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        aria-invalid={error !== undefined && error !== false && error !== null ? true : undefined}
        className={cn(
          sizeClasses[size as string] ?? sizeClasses.md,
          color ? colorVariantClasses(color, variant ?? 'filled') : '',
          classNames?.input,
        )}
        style={{ borderRadius: radiusCss(radius), ...styles?.input }}
        onCheckedChange={(next) => {
          const checked = Boolean(next);
          const event = {
            target: { checked },
            currentTarget: { checked },
            preventDefault: () => undefined,
            stopPropagation: () => undefined,
            nativeEvent: new MouseEvent('click'),
          } as unknown as CheckboxChangeEvent;
          onChange?.(event);
        }}
        {...(domProps as object)}
      >
        {icon}
      </ReuiCheckbox>
    );

    if (!hasLabelArea && !description && !error) {
      return checkbox;
    }

    return (
      <InputWrapper
        inputId={id ?? ''}
        label={undefined}
        description={undefined}
        error={error}
        errorProps={errorProps}
        classNames={classNames}
        styles={styles}
        className={className}
        maw={maw}
        miw={miw}
        w={w}
        m={m} mx={mx} my={my} mt={mt} mr={mr} mb={mb} ml={ml}
        p={p} px={px} py={py} pt={_pt} pr={pr} pb={pb} pl={pl}
      >
        <div className={cn('flex items-start gap-2', position === 'left' && 'flex-row-reverse')}>
          {checkbox}
          <div className='flex min-w-0 flex-col gap-1'>
            {hasLabelArea && (
              <label
                htmlFor={id}
                className={cn('text-sm leading-snug font-medium', disabled && 'cursor-not-allowed opacity-70', classNames?.label)}
                style={styles?.label}
                {...(labelProps as object)}
              >
                {label}
                {(withAsterisk || required) && <span className='text-destructive'> *</span>}
              </label>
            )}
            {description !== undefined && description !== null && description !== '' && description !== error && (
              <div className={cn('text-xs leading-snug text-muted-foreground', classNames?.description)} style={styles?.description} {...(descriptionProps as object)}>
                {description}
              </div>
            )}
          </div>
        </div>
      </InputWrapper>
    );
  },
);

export default makeComponentHookable(Checkbox);
