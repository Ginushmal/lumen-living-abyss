import { useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Icon, Logomark } from './Icons';

interface SettingsPanelProps {
  soundOn: boolean;
  reducedMotion: boolean;
  discoveredCount: number;
  onToggleSound: () => void;
  onToggleReducedMotion: () => void;
  onReset: () => void;
  onClose: () => void;
}

export default function SettingsPanel({
  soundOn,
  reducedMotion,
  discoveredCount,
  onToggleSound,
  onToggleReducedMotion,
  onReset,
  onClose,
}: SettingsPanelProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  useDialogFocus(modalRef);

  return (
    <div className="modal-layer" data-ui="true">
      <button className="modal-scrim" type="button" tabIndex={-1} aria-label="Close settings" onClick={onClose} />
      <div
        className="modal settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        ref={modalRef}
        tabIndex={-1}
        data-scrollable="true"
        data-testid="settings-panel"
      >
        <header className="modal__head">
          <div>
            <span className="eyebrow">Settings</span>
            <h2 id="settings-title">Tune the dark</h2>
          </div>
          <button className="btn-round btn-round--glass" type="button" onClick={onClose} data-testid="close-settings" aria-label="Close settings" data-autofocus>
            <Icon name="close" size={17} />
          </button>
        </header>

        <div className="settings-rows">
          <div className="setting-row">
            <div className="setting-row__text">
              <h3>Sound</h3>
              <p>A live score of low drones, glass chimes, sonar and whale song. Synthesized as you go — nothing is pre-recorded.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundOn}
              aria-label="Sound"
              data-testid="sound-switch"
              className={`switch${soundOn ? ' is-on' : ''}`}
              onClick={onToggleSound}
            >
              <span className="switch__knob" />
            </button>
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <h3>Calm motion</h3>
              <p>Slows the drift of light and softens ambient movement. Follows your system’s reduced-motion setting by default.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              aria-label="Calm motion"
              data-testid="motion-switch"
              className={`switch${reducedMotion ? ' is-on' : ''}`}
              onClick={onToggleReducedMotion}
            >
              <span className="switch__knob" />
            </button>
          </div>

          <div className="setting-row setting-row--reset">
            <div className="setting-row__text">
              <h3>Reset the expedition</h3>
              <p aria-live="polite">
                {confirmReset
                  ? discoveredCount === 0
                    ? 'Choose again to restart LUMEN at its first frame.'
                    : `Choose again to erase ${discoveredCount === 1 ? '1 field note' : `${discoveredCount} field notes`} and return LUMEN to its first frame.`
                  : 'Clears your field guide and returns LUMEN to its first frame. The ocean will be new again.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="reset-journey"
              className={`btn-quiet${confirmReset ? ' is-danger' : ''}`}
              onClick={() => {
                if (confirmReset) onReset();
                else setConfirmReset(true);
              }}
              onBlur={() => setConfirmReset(false)}
            >
              {confirmReset ? 'Erase & reset' : 'Reset'}
            </button>
          </div>
        </div>

        <div className="settings-about">
          <Logomark size={34} className="settings-about__mark" />
          <div>
            <span className="eyebrow">About this piece</span>
            <p>
              <b>LUMEN</b> is a living abyss drawn entirely in light. Every creature, particle, ripple and note is
              computed live in your browser using WebGL2, Canvas and Web Audio — no image, video or audio files.
            </p>
            <p className="settings-about__meta">Field Station 04 · Midnight &amp; Hadal · Best with headphones, in the dark</p>
          </div>
        </div>

        <footer className="modal__foot">
          <span className="modal__colophon">The deep remembers nothing. The water remembers light.</span>
          <button className="btn-primary btn-primary--small" type="button" onClick={onClose}>
            Back to the deep
            <Icon name="arrowRight" size={16} />
          </button>
        </footer>
      </div>
    </div>
  );
}
