import React from 'react';
import type { FamilyMember, MemberProfile } from '../types';
import { Icon, type IconName } from './icons/Icon';
import { MateAvatar } from './MateAvatar';
import { openMateProps } from '../utils/openMate';

interface PreCountdownGuideProps {
  /** Mates on the board being shown (a party's, or everyone) */
  members: FamilyMember[];
  songCount: number;
  winnerPickAvailable: boolean;
  countdownDate: Date | null;
  myMateId: string | null;
  getProfileForMember: (id: string) => MemberProfile | undefined;
  /** Opens the mate's picks and AI write-up */
  onSelectMate: (member: FamilyMember) => void;
  /** Opens Mates & Picks (or the login box for visitors) */
  onAddClick?: () => void;
  /** "Which mate are you?", shown above the list */
  myStanding?: React.ReactNode;
  /** More to show under How it works (Home passes the crowd favourites and winner tips) */
  children?: React.ReactNode;
}

const formatCountdownDay = (date: Date | null) =>
  date
    ? date.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : 'countdown day';

/**
 * Home before the countdown: how to play, then who's in and how far through their picks they are.
 */
export const PreCountdownGuide: React.FC<PreCountdownGuideProps> = ({
  members,
  songCount,
  winnerPickAvailable,
  countdownDate,
  myMateId,
  getProfileForMember,
  onSelectMate,
  onAddClick,
  myStanding,
  children,
}) => {
  const when = formatCountdownDay(countdownDate);
  const steps: Array<{ icon: IconName; title: string; text: string }> = [
    { icon: 'people', title: 'Add you and your mates', text: 'One name each. Whoever has the login can add the whole crew.' },
    { icon: 'music', title: 'Pick 10 songs each', text: `Choose from the ${songCount.toLocaleString()} songs in this year's Hottest 100. Order doesn't matter.` },
    ...(winnerPickAvailable
      ? [{ icon: 'crown' as IconName, title: 'Tip the #1', text: 'Optional. Tap the crown on the song you reckon wins. Call it and bag 50 bonus points.' }]
      : []),
    { icon: 'trophy', title: 'Watch it play out', text: `Picks lock at ${when}. Every pick that makes the countdown scores, and the higher it lands the more you get.` },
  ];

  const done = members.filter((m) => m.votes.length === 10).length;
  const sorted = [...members].sort((a, b) => b.votes.length - a.votes.length || a.name.localeCompare(b.name));

  return (
    <div className="pre-countdown-guide">
      <div className="guide-main">
      <section id="how-it-works" className="guide-card guide-steps" aria-labelledby="how-it-works-title">
        <h2 id="how-it-works-title" className="guide-title">How it works</h2>
        <ol className="guide-step-list">
          {steps.map((step, i) => (
            <li key={step.title} className="guide-step">
              <span className="guide-step-number">{i + 1}</span>
              <span className="guide-step-icon" aria-hidden><Icon name={step.icon} /></span>
              <h3 className="guide-step-title">{step.title}</h3>
              <p className="guide-step-text">{step.text}</p>
            </li>
          ))}
        </ol>
        <p className="guide-scoring">
          <strong>Scoring:</strong> a pick at #100 is worth 101 points, all the way up to 200 for #1. Songs that land in the Hottest 200 score 1 to 100.
        </p>
      </section>

      {children}
      </div>

      <section className="guide-card guide-whos-in" aria-labelledby="whos-in-title">
        <div className="guide-whos-in-header">
          <h2 id="whos-in-title" className="guide-title">Who's in</h2>
          {members.length > 0 && (
            <p className="guide-whos-in-summary">
              {members.length} {members.length === 1 ? 'mate' : 'mates'} · {done} with all 10 picks
            </p>
          )}
        </div>

        {myStanding}

        {members.length === 0 ? (
          <div className="guide-empty">
            <p className="guide-empty-text">Nobody's in yet. Be the first.</p>
          </div>
        ) : (
          <ul className="guide-mate-list">
            {sorted.map((m) => {
              const profile = getProfileForMember(m.id);
              const count = m.votes.length;
              const status = count === 10 ? 'done' : count === 0 ? 'empty' : 'partial';
              return (
                <li
                  key={m.id}
                  className={`guide-mate guide-mate--${status} ${m.id === myMateId ? 'is-me' : ''}`}
                  {...openMateProps(() => onSelectMate(m))}
                  aria-label={`See ${m.name}'s picks`}
                >
                  <div className="guide-mate-name-row">
                    <span className="guide-mate-who">
                      <MateAvatar member={m} />
                      <span className="guide-mate-name">{m.name}</span>
                      {m.id === myMateId && <span className="guide-mate-you">You</span>}
                    </span>
                    {profile?.label && <span className="guide-mate-label">{profile.label}</span>}
                  </div>
                  <div className="guide-mate-bar">
                    <div className="guide-mate-progress" aria-label={`${count} of 10 picks`}>
                      <div className="guide-mate-progress-fill" style={{ width: `${count * 10}%` }} />
                    </div>
                    {winnerPickAvailable && m.winnerSongId && (
                      <span className="guide-mate-crown" title="Has tipped a winner" aria-label="Has tipped a winner"><Icon name="crown" /></span>
                    )}
                  </div>
                  <span className="guide-mate-status">
                    {status === 'done' ? <><Icon name="check" /> All set</> : status === 'empty' ? 'No picks yet' : `${count} of 10`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {onAddClick && (
          <button type="button" onClick={onAddClick} className="guide-add-button">
            <Icon name="add" /> {members.length === 0 ? 'Add you and your mates' : 'Add mates or change picks'}
          </button>
        )}
      </section>
    </div>
  );
};
