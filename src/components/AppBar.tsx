import type { ReactNode } from 'react';

interface AppBarProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  /** Extra row below the title, for a search field or Category chips. */
  children?: ReactNode;
}

export function AppBar({ title, subtitle, onBack, children }: AppBarProps) {
  return (
    <header className="appbar">
      <div className="appbar-row">
        {onBack && (
          <button className="back" onClick={onBack} aria-label="Zurück">
            ‹
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{title}</h1>
          {subtitle && <p className="subtitle">{subtitle}</p>}
        </div>
      </div>
      {children}
    </header>
  );
}
