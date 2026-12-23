import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Switch as ReuiSwitch } from '@/components/ui/switch.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { ElementVariant, colorVariantClasses } from '@/lib/styleProps.ts';
import type { CheckboxChangeEvent } from './Checkbox.tsx';
import { CommonInputProps, InputWrapper } from './InputWrapper.tsx';

export interface SwitchProps extends Omit<CommonInputProps, 'size'>, Omit<ComponentPropsWithoutRef<'button'>, keyof CommonInputProps | 'size' | 'type' | 'color' | 'onChange' | 'defaultChecked'> {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?(event: CheckboxChangeEvent): void;
  color?: string;
  variant?: ElementVariant;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | (string & {});
  radius?: string | number;
  onLabel?: React.ReactNode;
  offLabel?: React.ReactNode;
  thumbIcon?: React.ReactNode;
  wrapperPosition?: 'left' | 'right';
  labelPosition?: 'left' | 'right';
  weight?: number;
  id?: string;
}

const sizeClasses: Record<string, string> = {
  xs: 'h-4.5 w-8 data-[state=checked]:[&>[data-slot=switch-thumb]]:translate-x-3.5 [&>[data-slot=switch-thumb]]:size-3.5',
  sm: 'h-5 w-9 data-[state=checked]:[&>[data-slot=switch-thumb]]:translate-x-4 [&>[data-slot=switch-thumb]]:size-4',
  md: '',
  lg: 'h-7 w-12 data-[state=checked]:[&>[data-slot=switch-thumb]]:translate-x-5 [&>[data-slot=switch-thumb]]:size-6',
  xl: 'h-8 w-14 data-[state=checked]:[&>[data-slot=switch-thumb]]:translate-x-6 [&>[data-slot=switch-thumb]]:size-7',
};

const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  ({ checked, defaultChecked, onChange, label, description, error, color, variant, size = 'md', radius, onLabel, offLabel, thumbIcon, wrapperPosition, labelPosition, className, classNames, styles, id, disabled, weight, ...rest }, ref) => {
    void radius; void weight;
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap: _gap, rowGap: _rowGap, columnGap: _columnGap, withAsterisk, required, wrapperProps: _wrapperProps, labelProps, descriptionProps, errorProps, maw, miw, w, h: _h, mih: _mih, mah: _mah, ...domProps } = rest as SwitchProps;
    const hasLabel = label !== undefined && label !== null && label !== '';

    const switchElement = (
      <ReuiSwitch
        ref={ref as React.Ref<HTMLButtonElement>}
        id={id}
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        aria-invalid={error !== undefined && error !== false && error !== null ? true : undefined}
        className={cn(
          sizeClasses[size as string] ?? '',
          color ? colorVariantClasses(color, variant ?? 'filled') : '',
          classNames?.input,
        )}
        style={styles?.input}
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
        {thumbIcon ?? (onLabel !== undefined || offLabel !== undefined ? <span className='text-[10px] leading-none'>{checked ? onLabel : offLabel}</span> : undefined)}
      </ReuiSwitch>
    );

    if (!hasLabel && !description && !error) {
      return switchElement;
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
        p={p} px={px} py={py} pt={pt} pr={pr} pb={pb} pl={pl}
      >
        <div className={cn('flex flex-col gap-1')}>
          <div className={cn('flex items-center gap-2', (wrapperPosition === 'left' || labelPosition === 'left') && 'flex-row-reverse')}>
            {switchElement}
            {hasLabel && (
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
          </div>
          {description !== undefined && description !== null && description !== '' && description !== error && (
            <div className={cn('text-xs leading-snug text-muted-foreground', classNames?.description)} style={styles?.description} {...(descriptionProps as object)}>
              {description}
            </div>
          )}
        </div>
      </InputWrapper>
    );
  },
);

export default makeComponentHookable(Switch);
