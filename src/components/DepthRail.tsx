import type { CSSProperties, KeyboardEvent } from 'react';
import { ZONES, depthAt, formatDepth } from '../data/zones';

interface DepthRailProps {
  depthT: number;
  zoneIndex: number;
  onChange: (t: number) => void;
}

const MAX = ZONES.length - 1;

function posVar(pct: number): CSSProperties {
  return { ['--pos' as string]: `${pct}%` } as CSSProperties;
}

export default function DepthRail({ depthT, zoneIndex, onChange }: DepthRailProps) {
  const depth = depthAt(depthT);
  const zone = ZONES[zoneIndex];
  const pct = Math.max(0, Math.min(100, (depthT / MAX) * 100));

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    let next: number | null = null;
    const cur = depthT;
    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        next = cur + 0.25;
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        next = cur - 0.25;
        break;
      case 'PageUp':
        next = cur + 1;
        break;
      case 'PageDown':
        next = cur - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = MAX;
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
    onChange(Math.max(0, Math.min(MAX, Math.round(next * 4) / 4)));
  };

  return (
    <aside className="depth-rail" aria-label="Depth sounding line" data-ui="true">
      <div className="depth-rail__head">
        <span className="eyebrow depth-rail__eyebrow">Sounding line</span>
        <div className="depth-rail__readout">
          <span className="depth-rail__metres">
            {formatDepth(depth)}
            <i>m</i>
          </span>
          <span className="depth-rail__zone">
            <i className="depth-rail__dot" aria-hidden="true" />
            {zone.label}
          </span>
        </div>
        <p className="depth-rail__note">{zone.descriptor}</p>
      </div>
      <div className="depth-rail__body">
        <div className="depth-rail__labels" aria-hidden="true">
          {ZONES.map((z, i) => (
            <span
              key={z.id}
              className={`depth-rail__label${i === zoneIndex ? ' is-active' : ''}${i < zoneIndex ? ' is-passed' : ''}`}
              style={posVar((i / MAX) * 100)}
            >
              <em>{z.label}</em>
              <small>{formatDepth(z.anchor)} m</small>
            </span>
          ))}
        </div>
        <div className="depth-rail__trackwrap">
          <div className="depth-rail__track" aria-hidden="true" style={{ ['--fill' as string]: `${pct}%` } as CSSProperties}>
            <div className="depth-rail__fill" />
            {ZONES.map((z, i) => (
              <span
                key={z.id}
                className={`depth-rail__tick${i === zoneIndex ? ' is-active' : ''}`}
                style={posVar((i / MAX) * 100)}
              />
            ))}
          </div>
          <input
            className="depth-rail__input"
            data-testid="depth-input"
            type="range"
            min={0}
            max={400}
            step={1}
            value={Math.round(depthT * 100)}
            onChange={(e) => onChange(Number(e.target.value) / 100)}
            onKeyDown={handleKey}
            aria-label="Depth"
            aria-valuetext={`${formatDepth(depth)} metres, ${zone.label} zone`}
          />
        </div>
      </div>
    </aside>
  );
}
