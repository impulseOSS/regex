import { ComponentPropsWithoutRef, forwardRef, useEffect, useRef } from 'react';
import { Textarea as ReuiTextarea } from '@/components/ui/textarea.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { radiusCss } from '@/lib/styleProps.ts';
import { CommonInputProps, InputWrapper, errorAriaProps, useGeneratedId } from './InputWrapper.tsx';

export interface TextAreaProps extends CommonInputProps, Omit<ComponentPropsWithoutRef<'textarea'>, keyof CommonInputProps | 'size' | 'color'> {
  autosize?: boolean;
  minRows?: number;
  maxRows?: number;
  variant?: string;
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  resize?: React.CSSProperties['resize'];
  rightSectionPointerEvents?: 'all' | 'none';
}

const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(
  (
    {
      className, value, label, description, error, placeholder, classNames, styles, size, radius, id, maw, miw, w,
      autosize, minRows, maxRows, variant, leftSection, rightSection, rightSectionPointerEvents, resize, rows, onInput, ...rest
    },
    ref,
  ) => {
    const inputId = useGeneratedId(id);
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb: _pb, pl, gap: _gap, rowGap: _rowGap, columnGap: _columnGap, withAsterisk, required, wrapperProps, labelProps, descriptionProps, errorProps, size: _domSize, inputWrapperOrder, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as TextAreaProps;
    void _domSize; void inputWrapperOrder;
    void variant; void size;

    const adjustHeight = (element: HTMLTextAreaElement | null) => {
      if (!autosize || !element) return;
      element.style.height = 'auto';
      const maxHeight = maxRows ? maxRows * 24 + 16 : undefined;
      element.style.height = `${Math.min(element.scrollHeight, maxHeight ?? Number.POSITIVE_INFINITY)}px`;
      if (maxHeight) element.style.overflowY = element.scrollHeight > maxHeight ? 'auto' : 'hidden';
    };

    useEffect(() => {
      adjustHeight(innerRef.current);
    }, [value, autosize, maxRows]);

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
        <div className='relative'>
          {leftSection && (
            <div className='pointer-events-none absolute top-2 left-0 flex items-center pl-2.5 text-muted-foreground [&_svg]:size-4'>
              {leftSection}
            </div>
          )}
          <ReuiTextarea
            ref={(node) => {
              innerRef.current = node;
              if (typeof ref === 'function') ref(node);
              else if (ref && typeof ref === 'object') (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current = node;
            }}
            id={inputId}
            value={value ?? undefined}
            placeholder={placeholder ?? (typeof label === 'string' ? label : undefined)}
            rows={rows ?? (autosize ? minRows ?? 2 : 2)}
            className={cn(leftSection && 'pl-8', rightSection && 'pr-9', classNames?.input)}
            style={{ borderRadius: radiusCss(radius), resize, ...styles?.input }}
            {...domProps}
            {...errorAriaProps(inputId, error, description)}
            onInput={(event) => {
              adjustHeight(event.currentTarget);
              onInput?.(event);
            }}
          />
          {rightSection && (
            <div className={cn(rightSectionPointerEvents !== 'all' && 'pointer-events-none', 'absolute top-2 right-0 flex items-center pr-1.5 text-muted-foreground [&_svg]:size-4')}>
              {rightSection}
            </div>
          )}
        </div>
      </InputWrapper>
    );
  },
);

export default makeComponentHookable(TextArea);
