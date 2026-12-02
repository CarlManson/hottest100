import React, { useId, useState } from 'react';
import { avatarUrl, fallbackAvatar } from '../utils/avatar';

interface MateAvatarProps {
  member: { name: string; avatarPath?: string };
  /** Any CSS length. Defaults to 2.25rem. */
  size?: number | string;
  className?: string;
  /** Leave the initials off the fallback (when something else, like a rank, sits on top) */
  noInitials?: boolean;
}

/** A mate's picture, or their fallback avatar (initials in a bubble of water) when they have none */
export const MateAvatar: React.FC<MateAvatarProps> = ({ member, size, className = '', noInitials = false }) => {
  const url = avatarUrl(member.avatarPath);
  const [failed, setFailed] = useState<string | null>(null);
  const style = size !== undefined ? ({ '--avatar-size': typeof size === 'number' ? `${size}px` : size } as React.CSSProperties) : undefined;

  if (url && failed !== url) {
    return (
      <span className={`mate-avatar ${className}`} style={style}>
        <img src={url} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(url)} />
      </span>
    );
  }
  return (
    <span className={`mate-avatar mate-avatar--fallback ${className}`} style={style}>
      <FallbackAvatarSvg name={member.name} noInitials={noInitials} />
    </span>
  );
};

/** The fallback drawing on its own (also used as the "no picture" choice in the avatar maker) */
export const FallbackAvatarSvg: React.FC<{ name: string; noInitials?: boolean }> = ({ name, noInitials = false }) => {
  const id = useId().replace(/:/g, '');
  const a = fallbackAvatar(name);
  const [light, deep] = a.water;
  const fontSize = a.initials.length > 1 ? 34 : 46;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`w${id}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#w${id})`} />
      {/* Light on the water's surface, and a darker swell below */}
      <ellipse cx="34" cy="6" rx="46" ry="16" fill="#fff" opacity="0.18" />
      <path
        d={`M0 ${a.waveY} C 18 ${a.waveY - 7}, 32 ${a.waveY + 6}, 50 ${a.waveY} S 82 ${a.waveY - 6}, 100 ${a.waveY + 1} V100 H0Z`}
        fill="#18235c"
        opacity="0.22"
      />
      {a.bubbles.map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke="#fff" strokeWidth="1.6" opacity={0.75 - i * 0.15} />
      ))}
      {/* Riso-style off-register print behind the letters */}
      {!noInitials && <text
        x="52.5"
        y="52.5"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={fontSize}
        fontWeight="900"
        fontFamily="Archivo, system-ui, sans-serif"
        fill="#18235c"
        opacity="0.35"
      >
        {a.initials}
      </text>}
      {!noInitials && <text
        x="50"
        y="50"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={fontSize}
        fontWeight="900"
        fontFamily="Archivo, system-ui, sans-serif"
        fill="#fff"
      >
        {a.initials}
      </text>}
    </svg>
  );
};
