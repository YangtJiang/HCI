import { useEffect, type ReactNode } from 'react';
import type { Action } from '../state/app';
import { pick } from '../i18n';

export type Dispatch = (a: Action) => void;

export function TopBar({ onBack, backLabel = pick('Back', '返回'), right }: { onBack?: () => void; backLabel?: string; right?: ReactNode }) {
  return (
    <header className="topbar">
      {onBack ? (
        <button type="button" className="topbar__back" onClick={onBack}>
          ‹ {backLabel}
        </button>
      ) : (
        <span />
      )}
      {right}
    </header>
  );
}

/** Bottom sheet dialog. Closes on backdrop tap or Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2 className="sheet__title">{title}</h2>
          <button type="button" className="sheet__close" onClick={onClose} aria-label={pick('Close', '关闭')}>
            ✕
          </button>
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>
  );
}

export function totalMinutes(list: { minutes: number }[]): number {
  return list.reduce((s, e) => s + e.minutes, 0);
}
