import React from 'react';
import { AUSSIE_HALF, type FaceOffRules } from '../utils/faceOffRules';
import { ExplorerSheet } from './ExplorerSheet';

interface Props {
  rules: FaceOffRules;
  onChange: (rules: FaceOffRules) => void;
  /** False when My list doesn't have the songs to keep every rule */
  met: boolean;
  onClose: () => void;
}

/** One rule: a heading and its choices, one of which is always on */
function Choice<T extends string | number | boolean>({ label, value, options, onPick, children }: { label: string; value: T; options: [T, string][]; onPick: (value: T) => void; children?: React.ReactNode }) {
  const id = React.useId();
  return (
    <>
      <h4 id={id}>{label}</h4>
      <div className="song-sort" role="group" aria-labelledby={id}>
        {options.map(([option, name]) => (
          <button key={name} type="button" aria-pressed={value === option} className={`song-sort-option${value === option ? ' is-active' : ''}`} onClick={() => onPick(option)}>{name}</button>
        ))}
      </div>
      {children && <p className="explorer-filters-tip">{children}</p>}
    </>
  );
}

/** Face-off's optional rules for which songs make the ten (src/utils/faceOffRules.ts) */
export const ExplorerRules: React.FC<Props> = ({ rules, onChange, met, onClose }) => (
  <ExplorerSheet title="Rules for your ten" onClose={onClose}>
    <div className="explorer-filters">
      <p>Keep picking the song you like more. These only decide which songs make your ten.</p>
      <Choice label="Songs by the same artist" value={rules.perArtist} options={[[0, 'Any'], [2, 'Up to 2'], [1, 'Just 1']]} onPick={(perArtist) => onChange({ ...rules, perArtist })}>
        {rules.perArtist > 0 && 'A song by two artists counts for both.'}
      </Choice>
      <Choice label="Aussie songs" value={rules.aussie} options={[['any', 'Any'], ['half', `At least ${AUSSIE_HALF}`], ['first', 'Aussie first']]} onPick={(aussie) => onChange({ ...rules, aussie })}>
        {rules.aussie === 'first' && 'Every Aussie song goes above the rest.'}
      </Choice>
      <Choice label="Like A Versions" value={rules.noCovers} options={[[false, 'Any'], [true, 'Leave out']]} onPick={(noCovers) => onChange({ ...rules, noCovers })} />
      {!met && <p className="explorer-rules-short" role="status">My list doesn't have enough songs for these rules, so the last spots go to the next best.</p>}
    </div>
    <div className="explorer-sheet-actions">
      <button type="button" className="explorer-cta" onClick={onClose}>Done</button>
    </div>
  </ExplorerSheet>
);
