import { useEffect, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Icon } from './Icons';

interface PhotoOverlayProps {
  gridOn: boolean;
  saved: boolean;
  error: boolean;
  onToggleGrid: () => void;
  onCapture: () => void;
  onExit: () => void;
}

export default function PhotoOverlay({ gridOn, saved, error, onToggleGrid, onCapture, onExit }: PhotoOverlayProps) {
  const layerRef = useRef<HTMLElement>(null);
  useDialogFocus(layerRef);
  const [idle, setIdle] = useState(false);
  const timerRef = useRef<number | null>(null);
  const hasTouch = typeof navigator !== 'undefined' && ((navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window);
  const canHide =
    !hasTouch &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  useEffect(() => {
    if (!canHide) return;
    const wake = (): void => {
      setIdle(false);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setIdle(true), 4200);
    };
    wake();
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [canHide]);

  useEffect(() => {
    if (!canHide || (!saved && !error)) return;
    setIdle(false);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setIdle(true), 4200);
  }, [saved, error, canHide]);

  return (
    <section
      ref={layerRef}
      className={`photo-layer${idle ? ' is-idle' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Photo mode"
      data-testid="photo-layer"
      tabIndex={-1}
    >
      <div className={`photo-grid${gridOn ? ' is-on' : ''}`} aria-hidden="true">
        <i className="photo-grid__v photo-grid__v--1" />
        <i className="photo-grid__v photo-grid__v--2" />
        <i className="photo-grid__h photo-grid__h--1" />
        <i className="photo-grid__h photo-grid__h--2" />
      </div>
      <div className="photo-corners" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>

      <div className="photo-top" data-ui="true">
        <span className="eyebrow photo-top__eyebrow">
          <i className="photo-top__dot" aria-hidden="true" /> Photo mode
        </span>
        <span className="photo-top__hint">
          Move to compose · click or tap the water to release light · <kbd>G</kbd> thirds · <kbd>Esc</kbd> to leave
        </span>
      </div>

      <div className="photo-bar" role="toolbar" aria-label="Photo mode controls" data-ui="true">
        <button
          type="button"
          className="photo-chip"
          onClick={onToggleGrid}
          data-testid="photo-grid-toggle"
          aria-pressed={gridOn}
          aria-label="Rule-of-thirds guides"
        >
          <Icon name="grid" size={16} />
          <span>Thirds</span>
          <kbd>G</kbd>
        </button>
        <button
          type="button"
          className={`btn-primary btn-primary--small photo-save${error ? ' is-error' : ''}`}
          onClick={onCapture}
          data-autofocus
          data-testid="photo-save"
        >
          <Icon name={saved ? 'check' : 'camera'} size={16} />
          <span>{error ? 'Try saving again' : saved ? 'Saved to downloads' : 'Save frame'}</span>
          <kbd>↵</kbd>
        </button>
        <button type="button" className="photo-chip" onClick={onExit} data-testid="photo-exit">
          <Icon name="close" size={16} />
          <span>Exit</span>
          <kbd>Esc</kbd>
        </button>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {error ? 'The frame could not be saved. Please try again.' : saved ? 'Frame saved to your downloads.' : ''}
      </span>
    </section>
  );
}
