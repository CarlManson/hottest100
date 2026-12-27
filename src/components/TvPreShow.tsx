import React, { useEffect, useState } from 'react';
import type { FamilyMember, MemberProfile, Song } from '../types';
import { SLIDE_MS, slideAt, smallCoverUrl, type MateStory, type Slide, type SlideSong, type Unfinished } from '../utils/preShow';
import { joinNames } from '../utils/winnerPick';
import { Icon } from './icons/Icon';
import type { IconName } from './icons/Icon';
import { MateAvatar } from './MateAvatar';

// The slides under TV mode's timer on countdown day. What goes on them is worked out in utils/preShow.ts.

/** Names the last call has room for */
const LAST_CALL_NAMES = 12;

/** A cover from public/covers, or the full-size one for a song added since those were made */
const Cover: React.FC<{ song: Song }> = ({ song }) => {
  const [full, setFull] = useState(false);
  return (
    <span className="tv-show__cover">
      {song.thumbnail ? (
        <img
          src={full ? song.thumbnail : smallCoverUrl(song.thumbnail)}
          alt=""
          decoding="async"
          onError={() => setFull(true)}
        />
      ) : <Icon name="music" />}
    </span>
  );
};

/** "Sam, Jo and Alex", or "Sam, Jo and 4 more" */
const someNames = (names: string[], max = 4) =>
  names.length <= max ? joinNames(names) : `${names.slice(0, max - 1).join(', ')} and ${names.length - max + 1} more`;

/** `stars`: the songs to point out, with the rest faded */
const SongRow: React.FC<{ songs: SlideSong[]; label?: (names: string[]) => string; stars?: string[] }> = ({ songs, label, stars = [] }) => (
  <ul className="tv-show__songs">
    {songs.map(({ song, names }) => (
      <li key={song.id} className={stars.length > 0 && !stars.includes(song.id) ? 'is-faded' : ''}>
        <Cover song={song} />
        <span className="tv-show__song-title">{song.title}</span>
        <span className="tv-show__song-artist">{song.artist}</span>
        {names && label && <strong className="tv-show__song-count">{label(names)}</strong>}
        {names && <span className="tv-show__song-names">{someNames(names)}</span>}
      </li>
    ))}
  </ul>
);

const Title: React.FC<{ icon: IconName; children: React.ReactNode; note?: React.ReactNode }> = ({ icon, children, note }) => (
  <div className="tv-show__title">
    <h2><Icon name={icon} /> {children}</h2>
    {note && <p>{note}</p>}
  </div>
);

const Faces: React.FC<{ mates: FamilyMember[] }> = ({ mates }) => (
  <span className="tv-show__faces">{mates.map((m) => <MateAvatar key={m.id} member={m} />)}</span>
);

const Story: React.FC<{ story: MateStory }> = ({ story }) => {
  switch (story.kind) {
    case 'fan':
      return <><strong>{story.count} {story.artist} songs</strong> in one top 10</>;
    case 'tip-left-out':
      return <>Tipping <strong>{story.tip.title}</strong> to win, but left it out of their top 10</>;
    case 'all-aussie':
      return <><strong>All ten</strong> picks are Australian</>;
    case 'few-aussie':
      return story.count === 0
        ? <><strong>Not one</strong> Australian song in their top 10</>
        : <><strong>Only {story.count}</strong> Australian {story.count === 1 ? 'song' : 'songs'} in their top 10</>;
    case 'crowd-pleaser':
      return <><strong>Every single pick</strong> is on someone else’s list too</>;
  }
};

const SlideBody: React.FC<{ slide: Slide; profile?: MemberProfile; startsAt: Date }> = ({ slide, profile, startsAt }) => {
  switch (slide.kind) {
    case 'mate': {
      const { mate, picks, story } = slide;
      return (
        <div className="tv-show__mate">
          <div className="tv-show__who">
            <MateAvatar member={mate} />
            <h2 className={mate.name.length > 12 ? 'is-long' : ''}>{mate.name}</h2>
            {profile?.label && <p className="tv-show__label">{profile.label}</p>}
            <p className="tv-show__story"><Story story={story} /></p>
          </div>
          <SongRow songs={picks.map((song) => ({ song }))} stars={'songIds' in story ? story.songIds : []} />
        </div>
      );
    }
    case 'favourites':
      return (
        <>
          <Title icon="fire">Crowd favourites</Title>
          <SongRow songs={slide.songs} label={(names) => `${names.length} mates`} />
        </>
      );
    case 'tips':
      return (
        <>
          <Title icon="crown">Tipped to win</Title>
          <SongRow songs={slide.songs} label={(names) => `${names.length} ${names.length === 1 ? 'tip' : 'tips'}`} />
        </>
      );
    case 'alike':
      return (
        <>
          <Faces mates={slide.mates} />
          <Title icon="people" note={`${slide.shared} of the same songs in their top 10s`}>
            {joinNames(slide.mates.map((m) => m.name))} think alike
          </Title>
          <SongRow songs={slide.songs} />
        </>
      );
    case 'unusual':
      return (
        <>
          <Faces mates={[slide.mate]} />
          <Title icon="diamond" note={`${slide.count} of their 10 picks are on nobody else’s list`}>
            {slide.mate.name} goes their own way
          </Title>
          <SongRow songs={slide.songs} />
        </>
      );
    case 'last-call': {
      const shown = slide.mates.length > LAST_CALL_NAMES ? slide.mates.slice(0, LAST_CALL_NAMES - 1) : slide.mates;
      const more = slide.mates.length - shown.length;
      const time = startsAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      return (
        <>
          <Title icon="alarm" note={`Picks lock at ${time}. Grab your phone and finish up.`}>Last call!</Title>
          <ul className="tv-show__last-call">
            {shown.map(({ mate, picks, needsTip }) => (
              <li key={mate.id}>
                <MateAvatar member={mate} />
                <span>
                  <strong>{mate.name}</strong>
                  <span>
                    {picks < 10 && `${10 - picks} more ${picks === 9 ? 'song' : 'songs'} to pick`}
                    {picks < 10 && needsTip && ', and '}
                    {needsTip && (picks < 10 ? 'no winner tipped' : 'No winner tipped')}
                  </span>
                </span>
              </li>
            ))}
            {more > 0 && <li className="is-more"><strong>and {more} more</strong></li>}
          </ul>
        </>
      );
    }
  }
};

interface Props {
  slides: Slide[];
  /** Mates for the last call, or nobody when it isn't time yet */
  unfinished: Unfinished[];
  profileFor: (memberId: string) => MemberProfile | undefined;
  startsAt: Date;
}

export const TvPreShow: React.FC<Props> = ({ slides, unfinished, profileFor, startsAt }) => {
  const [turn, setTurn] = useState(() => Math.floor(Date.now() / SLIDE_MS));
  useEffect(() => {
    const timer = window.setTimeout(() => setTurn(Math.floor(Date.now() / SLIDE_MS)), SLIDE_MS - (Date.now() % SLIDE_MS) + 20);
    return () => window.clearTimeout(timer);
  }, [turn]);

  const slide = slideAt(turn, slides, unfinished);
  if (!slide) return null;

  return (
    <div className="tv-show">
      <div key={`${slide.key}-${turn}`} className={`tv-show__slide is-${slide.kind}`}>
        <SlideBody slide={slide} profile={slide.kind === 'mate' ? profileFor(slide.mate.id) : undefined} startsAt={startsAt} />
      </div>
    </div>
  );
};
