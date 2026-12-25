import { Button as MantineButton, ButtonProps as MantineButtonProps } from '@mantine/core';
import { forwardRef, MouseEvent as ReactMouseEvent } from 'react';
import { makeComponentHookable } from 'shared';

export interface ButtonProps extends Omit<MantineButtonProps, 'onClick'> {
  type?: 'button' | 'submit' | 'reset';
  onClick?: (event: ReactMouseEvent<HTMLButtonElement, MouseEvent>) => void | Promise<void>;
}

/* Apple push button: capsule shape (from the theme), semibold label,
 * dimmed while disabled (HIG: buttons) instead of a hard border swap. */
const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ children, className, type = 'button', onClick, loading, disabled, variant = 'filled', ...rest }, ref) => {
    return (
      <MantineButton
        ref={ref}
        type={type}
        className={className}
        onClick={onClick}
        loading={disabled ? false : loading}
        disabled={disabled}
        variant={variant}
        {...rest}
        style={{
          cursor: loading ? 'wait' : undefined,
          opacity: disabled && variant !== 'subtle' && variant !== 'transparent' ? 0.4 : undefined,
          ...rest.style,
        }}
      >
        {children}
      </MantineButton>
    );
  },
);

export default makeComponentHookable(Button);
