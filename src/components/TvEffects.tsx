import React from 'react';
import type { HeatStage } from '../utils/heat';
import { Icon } from './icons/Icon';

// Deterministic pseudo-random so particles don't jump around between renders
const rand = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

const particleStyle = (i: number, extra: Record<string, string | number> = {}) =>
  ({
    '--x': `${rand(i) * 100}%`,
    '--delay': `${-rand(i + 100) * 6}s`,
    '--drift': `${(rand(i + 200) - 0.5) * 12}vw`,
    '--size': `${4 + rand(i + 300) * 8}px`,
    '--spin': `${rand(i + 400) * 720 - 360}deg`,
    '--hue-shift': Math.round(rand(i + 500) * 90 - 45),
    ...extra,
  }) as React.CSSProperties;

// Bubbles build up as the countdown heads to #1: more of them, rising faster. Only the stage
// changes these (a few times a broadcast), so bubbles already on screen never jump.
const BUBBLES: Record<Exclude<HeatStage, 'finale'>, { count: number; cycle: number }> = {
  idle: { count: 5, cycle: 24 },
  build: { count: 6, cycle: 21 },
  heat: { count: 10, cycle: 17 },
  fever: { count: 18, cycle: 13 },
};

/**
 * Occasional bubbles rising up the screen, like the first-load splash. Shown in TV mode
 * whenever the #1 confetti isn't falling (and on the pre-countdown screen), building up
 * through the countdown. Transform and opacity only, so it stays cheap on a TV's browser.
 */
export const TvBubbles: React.FC<{ stage?: Exclude<HeatStage, 'finale'> }> = ({ stage = 'idle' }) => {
  const { count, cycle } = BUBBLES[stage];
  return (
    <div className="tv-atmosphere tv-atmosphere--front" aria-hidden="true">
      <div className="tv-bubbles">
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className="tv-bubble"
            style={{
              '--x': `${6 + rand(i + 700) * 88}%`,
              '--size': `${1.1 + rand(i + 800) * 1.6}rem`,
              '--wobble': `${(rand(i + 900) - 0.5) * 5}vw`,
              '--duration': `${cycle * (0.8 + rand(i + 1100) * 0.4)}s`,
              // Spread the starts across the cycle; negative so the first ones appear straight away
              '--delay': `${-((i + rand(i + 1000) * 0.5) / count) * cycle}s`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    </div>
  );
};

interface TvAtmosphereProps {
  stage: HeatStage;
  revealKey: string | null;
}

/** Background layers for TV mode; all motion is CSS-driven by --tv-intensity and data-tv-stage. */
export const TvAtmosphere: React.FC<TvAtmosphereProps> = ({ stage, revealKey }) => {
  return (
    <>
    <div className="tv-atmosphere" aria-hidden="true">
      <div className="tv-atmosphere__glow tv-atmosphere__glow--a" />
      <div className="tv-atmosphere__glow tv-atmosphere__glow--b" />
      {revealKey && <div key={revealKey} className="tv-reveal-flash" />}
    </div>
    {stage !== 'finale' && <TvBubbles stage={stage} />}
    <div className="tv-atmosphere tv-atmosphere--front" aria-hidden="true">
      {stage === 'finale' && (
        <div className="tv-confetti">
          {Array.from({ length: 70 }, (_, i) => (
            <span key={i} className="tv-confetti__piece" style={particleStyle(i + 1000)} />
          ))}
        </div>
      )}
    </div>
    </>
  );
};

interface RehearsalControlsProps {
  step: number;
  totalSteps: number;
  setStep: (step: number) => void;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  speedMs: number;
  setSpeedMs: (ms: number) => void;
  currentPosition: number | null;
  stage: HeatStage;
}

export const RehearsalControls: React.FC<RehearsalControlsProps> = ({
  step, totalSteps, setStep, playing, setPlaying, speedMs, setSpeedMs, currentPosition, stage,
}) => (
  <div className="fixed bottom-3 right-3 z-50 flex flex-wrap items-center gap-2 rounded-xl bg-black/75 backdrop-blur px-3 py-2 text-white text-xs shadow-2xl opacity-30 hover:opacity-100 focus-within:opacity-100 transition-opacity">
    <span className="font-bold uppercase tracking-wider text-xs text-white/60">Rehearsal</span>
    <button onClick={() => setStep(Math.max(0, step - 1))} className="px-2 py-1 rounded bg-white/10 hover:bg-white/20" aria-label="Previous song">◀</button>
    <button onClick={() => setPlaying(!playing)} className="px-3 py-1 rounded bg-white/20 hover:bg-white/30 font-bold w-20">
      {playing ? 'Pause' : 'Play'}
    </button>
    <button onClick={() => setStep(Math.min(totalSteps, step + 1))} className="px-2 py-1 rounded bg-white/10 hover:bg-white/20" aria-label="Next song"><Icon name="play" /></button>
    <input
      type="range"
      min={0}
      max={totalSteps}
      value={step}
      onChange={(e) => setStep(Number(e.target.value))}
      className="w-48 sm:w-72 accent-white"
      aria-label="Countdown progress"
    />
    <select
      value={speedMs}
      onChange={(e) => setSpeedMs(Number(e.target.value))}
      className="bg-white/10 rounded px-2 py-1"
      aria-label="Playback speed"
    >
      <option value={3000}>Slow</option>
      <option value={1500}>Normal</option>
      <option value={500}>Fast</option>
    </select>
    <span className="tabular-nums w-28 text-right">
      {currentPosition ? `#${currentPosition}` : 'Not started'} · {stage}
    </span>
  </div>
);
