import React from 'react';
import { useAuth } from '../context/AuthContext';
import type { FamilyMember } from '../types';
import { MateAvatar } from './MateAvatar';

/** Whose picks a popup is about, always on show, and a dropdown when the login looks after more than one mate */
export const ExplorerMate: React.FC<{
  label: string;
  mates: FamilyMember[];
  mate: FamilyMember;
  onChange: (id: string) => void;
}> = ({ label, mates, mate, onChange }) => {
  const { userId, isStaff } = useAuth();
  const isOwn = (m: FamilyMember) => !!userId && m.userId === userId;
  const byName = [...mates].sort((a, b) => Number(isOwn(b)) - Number(isOwn(a)) || a.name.localeCompare(b.name));
  // Admin and Host can change everyone, so the ones they added come first
  const mine = byName.filter((m) => m.ownerId === userId);
  const others = byName.filter((m) => m.ownerId !== userId);
  const option = (m: FamilyMember) => <option key={m.id} value={m.id}>{m.name}{isOwn(m) ? ' (you)' : ''}: {m.votes.length} of 10</option>;

  return (
    <div className="explorer-mate">
      <MateAvatar member={mate} size="3rem" />
      <div className="explorer-mate-text">
        {mates.length === 1 ? (
          <>
            <span className="explorer-mate-label">{label}</span>
            <strong className="explorer-mate-name">{mate.name}</strong>
          </>
        ) : (
          <label>
            <span className="explorer-mate-label">{label}</span>
            <select value={mate.id} onChange={(e) => onChange(e.target.value)}>
              {isStaff && mine.length > 0 && others.length > 0
                ? <><optgroup label="Your mates">{mine.map(option)}</optgroup><optgroup label="Everyone else">{others.map(option)}</optgroup></>
                : byName.map(option)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
};

export interface Way<T extends string> { value: T; title: string; hint: string }

/** Add or replace: one choice from a few, each with a line on what it does */
export const ExplorerWays = <T extends string>({ label, ways, value, onChange }: { label: string; ways: Way<T>[]; value: T; onChange: (value: T) => void }) => (
  <fieldset className="explorer-ways">
    <legend className="sr-only">{label}</legend>
    {ways.map((way) => (
      <label key={way.value} className={`explorer-way${way.value === value ? ' is-on' : ''}`}>
        <input type="radio" name="explorer-way" checked={way.value === value} onChange={() => onChange(way.value)} />
        <span><strong>{way.title}</strong><span>{way.hint}</span></span>
      </label>
    ))}
  </fieldset>
);
