import { useRef } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Icon } from './Icons';

interface HelpPanelProps {
  onClose: () => void;
}

const STEPS: Array<{ icon: string; title: string; text: string }> = [
  { icon: 'mouse', title: 'Move', text: 'The water leans toward your light, and small things wake in its wake.' },
  { icon: 'droplet', title: 'Release light', text: 'Click or tap open water. Lanterns gather. Every fifth light wakes something rare.' },
  { icon: 'ripple', title: 'Sound the dark', text: 'Press Space or tap Sonar. Echoes reveal what hides in the blue.' },
  { icon: 'wave', title: 'Dive', text: 'Drag the sounding line, scroll, or press 1–5. From sunlit water to the Hadal trench.' },
  { icon: 'still', title: 'Be still', text: 'When you stop moving, shy things come out to look at you. Reach out slowly and say hello.' },
  { icon: 'camera', title: 'Keep a frame', text: 'Press P or tap Photo for photo mode. Compose the living scene, then save a print.' },
];

const KEYS: Array<[string, string]> = [
  ['Space', 'Sonar'],
  ['Click / tap', 'Release light · feed'],
  ['Scroll · 1–5 · ↓', 'Dive'],
  ['↑ · W', 'Rise'],
  ['G', 'Field guide · thirds in photo'],
  ['P', 'Photo mode (toggle)'],
  ['M', 'Sound'],
  ['R', 'Release light at centre'],
  ['Enter', 'Begin · save frame'],
  ['?', 'This guide'],
  ['Esc', 'Close · leave photo'],
];

export default function HelpPanel({ onClose }: HelpPanelProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  useDialogFocus(modalRef);

  return (
    <div className="modal-layer" data-ui="true">
      <button className="modal-scrim" type="button" tabIndex={-1} aria-label="Close how to explore" onClick={onClose} />
      <div
        className="modal help-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        ref={modalRef}
        tabIndex={-1}
        data-scrollable="true"
        data-testid="help-panel"
      >
        <header className="modal__head">
          <div>
            <span className="eyebrow">A quiet guide</span>
            <h2 id="help-title">How to explore</h2>
          </div>
          <button className="btn-round btn-round--glass" type="button" onClick={onClose} data-testid="close-help" aria-label="Close how to explore" data-autofocus>
            <Icon name="close" size={17} />
          </button>
        </header>

        <p className="help__lede">Nothing to finish. Everything to notice.</p>

        <ul className="help__steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="help-step">
              <span className="help-step__icon" aria-hidden="true">
                <Icon name={s.icon} size={19} />
              </span>
              <span className="help-step__num" aria-hidden="true">
                0{i + 1}
              </span>
              <div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="help__keys">
          <span className="eyebrow">Keys &amp; gestures</span>
          <dl className="shortcut-grid">
            {KEYS.map(([k, v]) => (
              <div key={k} className="shortcut">
                <dt>
                  <kbd>{k}</kbd>
                </dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="help__rules">
          <span className="eyebrow">Field rules</span>
          <p>
            Locked field notes hold their own riddles. When five lives are known, knock three times before the echo
            fades. And when you think you have seen everything, stop moving. The deep is patient.
          </p>
        </div>

        <footer className="modal__foot help__foot">
          <p className="modal__colophon">
            Drawn in code. Every creature, light and note is synthesized live in your browser — no images, no video, no samples.
          </p>
          <button className="btn-primary btn-primary--small" type="button" onClick={onClose}>
            Back to the water
            <Icon name="arrowRight" size={16} />
          </button>
        </footer>
      </div>
    </div>
  );
}
