import { useEffect, useRef, type CSSProperties } from 'react';
import { SPECIES, SPECIES_BY_ID, TOTAL_SPECIES, type SpeciesId } from '../data/species';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Icon, Sigil, pad2 } from './Icons';

interface FieldGuideProps {
  discovered: Set<SpeciesId>;
  selected: SpeciesId | null;
  onSelect: (id: SpeciesId) => void;
  onBack: () => void;
  onClose: () => void;
  zoneLabel: string;
  depthText: string;
}

function speciesStyle(id: SpeciesId): CSSProperties {
  return { ['--sp' as string]: SPECIES_BY_ID[id].color } as CSSProperties;
}

export default function FieldGuide({
  discovered,
  selected,
  onSelect,
  onBack,
  onClose,
  zoneLabel,
  depthText,
}: FieldGuideProps) {
  const panelRef = useRef<HTMLElement>(null);
  useDialogFocus(panelRef);

  useEffect(() => {
    if (!selected) return;
    const t = window.setTimeout(() => {
      const el = panelRef.current?.querySelector<HTMLElement>('[data-detail-focus]');
      el?.focus({ preventScroll: true });
    }, 30);
    return () => window.clearTimeout(t);
  }, [selected]);

  const count = discovered.size;
  const selectedDef = selected ? SPECIES_BY_ID[selected] : null;
  const selectedKnown = selected ? discovered.has(selected) : false;

  const handleBack = (): void => {
    const previous = selected;
    onBack();
    window.setTimeout(() => {
      if (!previous) return;
      panelRef.current?.querySelector<HTMLElement>(`[data-species="${previous}"]`)?.focus({ preventScroll: true });
    }, 70);
  };

  return (
    <div className="panel-layer" data-ui="true">
      <button className="panel-scrim" type="button" tabIndex={-1} aria-label="Close field guide" onClick={onClose} />
      <aside
        className="guide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        data-scrollable="true"
        ref={panelRef}
        tabIndex={-1}
        data-testid="guide-panel"
      >
        <header className="guide__head">
          <div>
            <span className="eyebrow">Field guide</span>
            <h2 id="guide-title">{selected ? 'Specimen record' : 'Eight lives in the dark'}</h2>
          </div>
          <button className="btn-round btn-round--glass" type="button" onClick={onClose} data-testid="close-guide" aria-label="Close field guide" data-autofocus>
            <Icon name="close" size={17} />
          </button>
        </header>

        <div className="guide__progress" aria-label={`${count} of ${TOTAL_SPECIES} species logged`}>
          <div className="guide__progress-meta">
            <span>
              <b>{pad2(count)}</b> logged
            </span>
            <span>{count >= TOTAL_SPECIES ? 'The guide is complete' : `${TOTAL_SPECIES - count} still hidden`}</span>
          </div>
          <div className="guide__bar" aria-hidden="true">
            <i style={{ width: `${(count / TOTAL_SPECIES) * 100}%` }} />
          </div>
        </div>

        <div className="guide__body" data-scrollable="true">
          {!selectedDef && (
            <ul className="guide__list">
              {SPECIES.map((s) => {
                const known = discovered.has(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={`guide-item${known ? ' is-known' : ' is-locked'}`}
                      style={speciesStyle(s.id)}
                      data-species={s.id}
                      data-known={known ? 'true' : 'false'}
                      onClick={() => onSelect(s.id)}
                      aria-label={
                        known
                          ? `${s.latin}, ${s.common} — logged. Open specimen record.`
                          : `Specimen ${s.number}, not yet recorded. Clue: ${s.lockedClue}`
                      }
                    >
                      <span className="guide-item__sigil" aria-hidden="true">
                        <Sigil id={s.id} size={38} />
                      </span>
                      <span className="guide-item__text">
                        <span className="guide-item__top">
                          <span className="guide-item__num">{s.number}</span>
                          {known ? (
                            <span className="guide-item__latin">{s.latin}</span>
                          ) : (
                            <span className="guide-item__unknown">Unrecorded</span>
                          )}
                        </span>
                        {known ? (
                          <span className="guide-item__sub">
                            {s.common} <i aria-hidden="true">·</i> {s.range}
                          </span>
                        ) : (
                          <span className="guide-item__clue">{s.lockedClue}</span>
                        )}
                      </span>
                      <span className="guide-item__chev" aria-hidden="true">
                        <Icon name="arrowRight" size={15} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {selectedDef && !selectedKnown && (
            <div className="guide-detail is-locked" style={speciesStyle(selectedDef.id)}>
              <button type="button" className="guide__back" onClick={handleBack}>
                <Icon name="arrowLeft" size={15} /> All specimens
              </button>
              <div className="detail-hero">
                <div className="detail-sigil" aria-hidden="true">
                  <span className="detail-sigil__ring" />
                  <Sigil id={selectedDef.id} size={112} />
                </div>
                <div className="detail-title">
                  <span className="eyebrow">Specimen {selectedDef.number} · Unrecorded</span>
                  <h3 data-detail-focus tabIndex={-1}>Not yet seen</h3>
                  <p className="detail-common">The dark keeps this one hidden</p>
                </div>
              </div>
              <div className="detail-riddle">
                <span className="eyebrow">A clue, nothing more</span>
                <p>{selectedDef.lockedClue}</p>
              </div>
              <p className="detail-footnote">
                When you meet it, its name and field note will be written here. Sound the dark, give light, or simply stay still.
              </p>
            </div>
          )}

          {selectedDef && selectedKnown && (
            <div className="guide-detail is-known" style={speciesStyle(selectedDef.id)}>
              <button type="button" className="guide__back" onClick={handleBack}>
                <Icon name="arrowLeft" size={15} /> All specimens
              </button>
              <div className="detail-hero">
                <div className="detail-sigil" aria-hidden="true">
                  <span className="detail-sigil__ring" />
                  <Sigil id={selectedDef.id} size={112} />
                </div>
                <div className="detail-title">
                  <span className="eyebrow">
                    Specimen {selectedDef.number} · Logged
                  </span>
                  <h3 data-detail-focus tabIndex={-1}>{selectedDef.latin}</h3>
                  <p className="detail-common">{selectedDef.common}</p>
                </div>
              </div>

              <dl className="detail-meta">
                <div>
                  <dt>Zone</dt>
                  <dd>{selectedDef.zone}</dd>
                </div>
                <div>
                  <dt>Depth</dt>
                  <dd>{selectedDef.range}</dd>
                </div>
                <div>
                  <dt>Size</dt>
                  <dd>{selectedDef.size}</dd>
                </div>
              </dl>

              <div className="detail-note">
                <span className="eyebrow">Field note</span>
                <p>{selectedDef.note}</p>
              </div>

              <div className="detail-traits">
                {selectedDef.traits.map((t) => (
                  <div className="trait" key={t.label}>
                    <div className="trait__meta">
                      <span>{t.label}</span>
                      <span>{pad2(t.value)}</span>
                    </div>
                    <div className="trait__bar" aria-hidden="true">
                      <i style={{ width: `${t.value}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <p className="detail-footnote">
                {selectedDef.id === 'balaena'
                  ? 'The guide is richer for it. It carried the night sky across the water, and kept going.'
                  : 'Logged in the field guide. Its light is waiting in the water.'}
              </p>
            </div>
          )}
        </div>

        <footer className="guide__foot">
          <span>
            {zoneLabel} · {depthText}
          </span>
          <span>Lumen · Field Station 04</span>
        </footer>
      </aside>
    </div>
  );
}
