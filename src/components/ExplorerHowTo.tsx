import React from 'react';
import { Icon, type IconName } from './icons/Icon';

const STEPS: { icon: IconName; look: string; swipe: string; mouse: string; does: string; more: string }[] = [
  { icon: 'swipe-left', look: 'reject', swipe: 'Swipe left', mouse: 'Drag left', does: 'Reject it', more: "It won't come up again" },
  { icon: 'tap', look: 'add', swipe: 'Tap the cover', mouse: 'Click the cover', does: 'Add it', more: 'It goes in My list' },
  { icon: 'swipe-right', look: 'back', swipe: 'Swipe right', mouse: 'Drag right', does: 'Go back', more: 'Undoes your last answer' },
  { icon: 'refresh', look: 'skip', swipe: 'Skip for now', mouse: 'Skip for now', does: 'Not sure yet', more: 'It comes back at the end' },
];

/** Covers Listen through until they start, saying what each move does */
export const ExplorerHowTo: React.FC<{ started: boolean; onStart: () => void }> = ({ started, onStart }) => (
  <section className="explorer-howto" aria-labelledby="explorer-howto-title">
    <div className="explorer-howto-body">
      <h3 id="explorer-howto-title">How it works</h3>
      <p>Hear a clip of each song, then:</p>
      <ul>
        {STEPS.map(({ icon, look, swipe, mouse, does, more }) => (
          <li key={icon} className={`is-${look}`}>
            <span className="explorer-howto-icon"><Icon name={icon} /></span>
            <span>
              <strong><span className="is-touch">{swipe}</span><span className="is-keys">{mouse}</span></strong>
              <span><b>{does}.</b> {more}.</span>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="explorer-cta" autoFocus onClick={onStart}>{started ? 'Keep listening' : 'Start listening'}</button>
    </div>
  </section>
);
