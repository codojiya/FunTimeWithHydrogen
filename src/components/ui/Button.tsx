import { forwardRef, type ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', className = '', children, ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-2 font-medium select-none rounded-[8px] transition-all duration-100 ease-native active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary: 'bg-accent text-on-accent hover:bg-accent-hover shadow-sm',
      secondary: 'bg-elevated text-primary border border-border hover:bg-hover',
      ghost: 'bg-transparent text-secondary hover:text-primary hover:bg-hover',
      danger: 'bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-9 px-3.5 text-[13.5px]',
      md: 'h-10 px-5 text-[15px]',
      lg: 'h-11 px-6 text-[15.5px]',
    };

    return (
      <button
        ref={ref}
        className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';
