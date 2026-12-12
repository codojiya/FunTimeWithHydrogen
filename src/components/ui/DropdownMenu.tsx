import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface MenuAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
}

export function DropdownMenu({
  actions,
  trigger,
  align = 'right',
  ariaLabel = 'More actions',
}: {
  actions: MenuAction[];
  trigger?: ReactNode;
  align?: 'left' | 'right';
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-muted hover:bg-hover hover:text-primary transition-colors duration-100"
      >
        {trigger ?? <MoreHorizontal className="h-4 w-4" />}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute top-full z-40 mt-1.5 min-w-[196px] rounded-[10px] border border-border bg-elevated p-1.5 animate-view-enter ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ boxShadow: 'var(--shadow-elevated)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {actions.map((action, idx) => (
            <div key={`${action.label}-${idx}`}>
              {action.separatorBefore && <div className="my-1 h-px bg-border" />}
              <button
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => {
                  setOpen(false);
                  action.onClick();
                }}
                className={`flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-left text-[13.5px] transition-colors duration-100 disabled:opacity-45 disabled:pointer-events-none ${
                  action.destructive
                    ? 'text-danger hover:bg-danger/10'
                    : 'text-primary hover:bg-hover'
                }`}
              >
                {action.icon && <span className="shrink-0 opacity-85">{action.icon}</span>}
                <span className="truncate">{action.label}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
