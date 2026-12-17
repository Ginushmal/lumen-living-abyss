import type { CSSProperties } from 'react';
import { SPECIES_BY_ID, type SpeciesId } from '../data/species';
import { ZONES, depthAt, formatDepth, temperatureAt } from '../data/zones';
import { Icon, Logomark, Sigil, pad2 } from './Icons';

export type AppMode = 'arrival' | 'exploring' | 'photo';

export interface Hint {
  key: string;
  text: string;
  kbd?: string;
}

export interface ToastItem {
  id: number;
  kind: 'species' | 'event';
  speciesId?: SpeciesId;
  eyebrow: string;
  title: string;
  subtitle?: string;
  leaving?: boolean;
}

export interface EpigraphItem {
  id: number;
  eyebrow: string;
  text: string;
  leaving?: boolean;
}

/* ------------------------------------------------------------------ */
/*  Top bar                                                            */
/* ------------------------------------------------------------------ */

interface TopBarProps {
  mode: AppMode;
  depthT: number;
  zoneIndex: number;
  discoveredCount: number;
  onOpenGuide: () => void;
  onOpenHelp: () => void;
}

export function TopBar({ mode, depthT, zoneIndex, discoveredCount, onOpenGuide, onOpenHelp }: TopBarProps) {
  const depth = depthAt(depthT);
  const zone = ZONES[zoneIndex];
  const temp = temperatureAt(depthT);
  return (
    <header className={`topbar${mode === 'arrival' ? ' topbar--arrival' : ''}`} data-ui="true">
      <div className="brand" aria-label="Lumen — A field guide to the dark">
        <span className="brand__mark">
          <Logomark size={34} />
        </span>
        <span className="brand__text">
          <span className="brand__name">LUMEN</span>
          <span className="brand__sub">A field guide to the dark</span>
        </span>
      </div>

      <div className="telemetry" aria-label={`${formatDepth(depth)} metres, ${zone.label} zone, ${temp.toFixed(1)} degrees Celsius`}>
        <span className="telemetry__live">
          <i aria-hidden="true" /> Live
        </span>
        <span className="telemetry__sep" aria-hidden="true" />
        <span className="telemetry__data">{formatDepth(depth)} m</span>
        <span className="telemetry__sep" aria-hidden="true" />
        <span className="telemetry__data">{zone.label} zone</span>
        <span className="telemetry__sep" aria-hidden="true" />
        <span className="telemetry__data">{temp.toFixed(1)}°C</span>
      </div>

      <div className="topbar__actions">
        <button
          type="button"
          className="btn-guide"
          onClick={onOpenGuide}
          data-testid="open-guide"
          aria-haspopup="dialog"
          aria-label={`Open field guide. ${discoveredCount} of 8 species logged.`}
          title="Field guide (G)"
        >
          <Icon name="guide" size={17} />
          <span className="btn-guide__label">Field guide</span>
          <span className="btn-guide__count">
            {pad2(discoveredCount)}
            <small>/08</small>
          </span>
        </button>
        <button type="button" className="btn-round btn-round--glass btn-help" onClick={onOpenHelp} data-testid="open-help" aria-label="How to explore" title="How to explore (?)">
          <span className="btn-help__glyph" aria-hidden="true">
            ?
          </span>
        </button>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/*  Bottom bar                                                         */
/* ------------------------------------------------------------------ */

interface BottomBarProps {
  mode: AppMode;
  soundOn: boolean;
  hint: Hint | null;
  showWhisper: boolean;
  resonanceCount: number;
  canResonate: boolean;
  onToggleSound: () => void;
  onOpenSettings: () => void;
  onSonar: () => void;
  onPhoto: () => void;
}

export function BottomBar({
  mode,
  soundOn,
  hint,
  showWhisper,
  resonanceCount,
  canResonate,
  onToggleSound,
  onOpenSettings,
  onSonar,
  onPhoto,
}: BottomBarProps) {
  const exploring = mode === 'exploring';
  return (
    <div className="bottombar" data-ui="true">
      <div className="bottom-cluster bottom-cluster--left">
        <button
          type="button"
          className={`sound-pill${soundOn ? ' is-on' : ''}`}
          onClick={onToggleSound}
          data-testid="sound-toggle"
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Sound on. Mute ambient sound.' : 'Listen. Turn sound on.'}
          title={soundOn ? 'Sound on — mute (M)' : 'Listen — sound is optional (M)'}
        >
          <span className="eq" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="sound-pill__label">{soundOn ? 'Sound on' : 'Listen'}</span>
        </button>
        <button type="button" className="btn-round btn-round--glass" onClick={onOpenSettings} data-testid="open-settings" aria-label="Settings" title="Settings" aria-haspopup="dialog">
          <Icon name="gear" size={17} />
        </button>
      </div>

      {exploring && hint && showWhisper && (
        <div className="whisper-anchor" key={hint.key}>
          <div className="whisper">
            <span className="whisper__line" aria-hidden="true" />
            <span className="whisper__text">{hint.text}</span>
            {hint.kbd && <kbd className="whisper__kbd">{hint.kbd}</kbd>}
          </div>
        </div>
      )}

      {exploring && (
        <div className="bottom-cluster bottom-cluster--right">
          <button
            type="button"
            className="action-btn"
            onClick={onSonar}
            data-testid="sonar-button"
            aria-label="Sonar — sound the dark. Shortcut: Space."
            title="Sonar — sound the dark (Space)"
          >
            <Icon name="ripple" size={17} />
            <span className="action-btn__label">Sonar</span>
            {canResonate && (
              <span className="res-pips" aria-hidden="true" title="Resonance">
                {[0, 1, 2].map((i) => (
                  <i key={i} className={i < resonanceCount ? 'is-lit' : ''} />
                ))}
              </span>
            )}
            <kbd>Space</kbd>
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={onPhoto}
            data-testid="photo-button"
            aria-label="Photo mode. Shortcut: P."
            title="Photo mode (P)"
          >
            <Icon name="camera" size={17} />
            <span className="action-btn__label">Photo</span>
            <kbd>P</kbd>
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Hero overlay                                                       */
/* ------------------------------------------------------------------ */

interface HeroOverlayProps {
  leaving: boolean;
  onBegin: () => void;
  onHelp: () => void;
}

export function HeroOverlay({ leaving, onBegin, onHelp }: HeroOverlayProps) {
  return (
    <div className={`hero-layer${leaving ? ' is-leaving' : ''}`} aria-hidden={leaving}>
      <div className="hero-scrim" aria-hidden="true" />
      <div className="hero-grain" aria-hidden="true" />
      <section className="hero" aria-label="Welcome to Lumen">
        <p className="hero__kicker">
          <i className="hero__kicker-dot" aria-hidden="true" />
          Field Station 04 <span aria-hidden="true">·</span> 1,840 m <span aria-hidden="true">·</span> Midnight
        </p>
        <h1 className="hero__title" aria-label="Let loose the deep.">
          <span className="hero__line">
            <span>Let loose</span>
          </span>
          <span className="hero__line hero__line--italic">
            <span>the deep.</span>
          </span>
        </h1>
        <p className="hero__lede">
          A living ocean drawn entirely in light. Stir the water. Feed the dark.{' '}
          <span className="hero__lede-em">See what answers.</span>
        </p>
        <div className="hero__cta-row">
          <button
            type="button"
            className="btn-primary btn-primary--hero"
            onClick={onBegin}
            tabIndex={leaving ? -1 : 0}
            data-testid="begin-descent"
          >
            <span className="btn-primary__halo" aria-hidden="true" />
            <span className="btn-primary__label">Begin the descent</span>
            <span className="btn-primary__icon" aria-hidden="true">
              <Icon name="arrowDown" size={16} />
            </span>
          </button>
          <button type="button" className="btn-ghost" onClick={onHelp} tabIndex={leaving ? -1 : 0}>
            How to explore
            <Icon name="arrowUpRight" size={14} />
          </button>
        </div>
        <p className="hero__micro">
          <span className="hero__micro-dot" aria-hidden="true" />
          Sound rises with you <span aria-hidden="true">·</span> Eight lives wait in the dark
        </p>
      </section>
      <p className="hero__aside" aria-hidden="true">
        <span>An interactive bestiary of the unseen</span>
        <i />
        <span>Volume I</span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Toasts                                                             */
/* ------------------------------------------------------------------ */

export function ToastStack({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const sp = t.speciesId ? SPECIES_BY_ID[t.speciesId] : null;
        const style = sp ? ({ ['--sp' as string]: sp.color } as CSSProperties) : undefined;
        return (
          <div key={t.id} className={`toast toast--${t.kind}${t.leaving ? ' is-leaving' : ''}`} style={style}>
            <span className="toast__sigil" aria-hidden="true">
              {sp ? <Sigil id={sp.id} size={34} /> : <Icon name="spark" size={20} />}
            </span>
            <span className="toast__body">
              <span className="eyebrow toast__eyebrow">{t.eyebrow}</span>
              <strong className="toast__title">{t.title}</strong>
              {t.subtitle && <span className="toast__sub">{t.subtitle}</span>}
            </span>
            <button type="button" className="toast__close" onClick={() => onDismiss(t.id)} aria-label="Dismiss notification">
              <Icon name="close" size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Epigraph                                                           */
/* ------------------------------------------------------------------ */

export function Epigraph({ item }: { item: EpigraphItem | null }) {
  if (!item) return null;
  return (
    <div key={item.id} className={`epigraph${item.leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite">
      <span className="eyebrow epigraph__eyebrow">{item.eyebrow}</span>
      <p className="epigraph__text">{item.text}</p>
    </div>
  );
}
