import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  selected?: boolean;
}

export function Card({
  interactive,
  selected,
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`bg-surface rounded-lg border transition-colors duration-100 ease-native ${
        selected
          ? 'border-accent bg-selected'
          : 'border-border'
      } ${interactive ? 'hover:bg-hover cursor-pointer' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
