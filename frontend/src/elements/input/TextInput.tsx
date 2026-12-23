import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Input as ReuiInput } from '@/components/ui/input.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { radiusCss } from '@/lib/styleProps.ts';
import { CommonInputProps, InputWrapper, errorAriaProps, inputSizeClass, useGeneratedId } from './InputWrapper.tsx';

export interface TextInputProps extends CommonInputProps, Omit<ComponentPropsWithoutRef<'input'>, keyof CommonInputProps | 'size' | 'color' | 'prefix'> {
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  leftSectionWidth?: number | string;
  rightSectionWidth?: number | string;
  rightSectionPointerEvents?: 'all' | 'none';
  rightSectionProps?: Record<string, unknown>;
  prefix?: React.ReactNode;
  variant?: string;
  __textInput?: never;
}

const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  (
    {
      className, value, label, description, error, placeholder, leftSection, rightSection, classNames, styles, size, radius,
      id, maw, miw, w, leftSectionWidth, rightSectionWidth, rightSectionPointerEvents, rightSectionProps, prefix, variant, ...rest
    },
    ref,
  ) => {
    const inputId = useGeneratedId(id);
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb: _pb, pl, gap: _gap, rowGap: _rowGap, columnGap: _columnGap, withAsterisk, required, wrapperProps, labelProps, descriptionProps, errorProps, size: _domSize, inputWrapperOrder, prefix: _domPrefix, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as TextInputProps;
    void _domSize; void inputWrapperOrder; void _domPrefix;
    void leftSectionWidth; void rightSectionWidth; void variant; void prefix;

    return (
      <InputWrapper
        label={label}
        description={description}
        error={error}
        withAsterisk={withAsterisk}
        required={required}
        wrapperProps={wrapperProps}
        labelProps={labelProps}
        descriptionProps={descriptionProps}
        errorProps={errorProps}
        classNames={classNames}
        styles={styles}
        inputId={inputId}
        className={className}
        maw={maw}
        miw={miw}
        w={w}
        m={m} mx={mx} my={my} mt={mt} mr={mr} mb={mb} ml={ml}
        p={p} px={px} py={py} pt={pt} pr={pr} pb={pl} pl={pl}
      >
        <div className={cn('relative', classNames?.wrapper)} style={styles?.wrapper}>
          {leftSection && (
            <div
              className={cn('pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-muted-foreground [&_svg]:size-4', classNames?.section)}
              style={styles?.section}
            >
              {leftSection}
            </div>
          )}
          <ReuiInput
            ref={ref}
            id={inputId}
            value={value ?? undefined}
            placeholder={placeholder ?? (typeof label === 'string' ? label : undefined)}
            className={cn(
              inputSizeClass(size),
              leftSection && 'pl-8',
              rightSection && 'pr-9',
              classNames?.input,
            )}
            style={{ borderRadius: radiusCss(radius), ...styles?.input }}
            {...domProps}
            {...errorAriaProps(inputId, error, description)}
          />
          {rightSection && (
            <div
              className={cn(
                'absolute inset-y-0 right-0 flex items-center pr-1.5 text-muted-foreground [&_svg]:size-4',
                rightSectionPointerEvents === 'none' && 'pointer-events-none',
                classNames?.section,
              )}
              style={styles?.section}
              {...(rightSectionProps as object)}
            >
              {rightSection}
            </div>
          )}
        </div>
      </InputWrapper>
    );
  },
);

export default makeComponentHookable(TextInput);
