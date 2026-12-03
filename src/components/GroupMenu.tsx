import React, { useEffect, useRef, useState } from 'react';
import { useGroupView } from '../hooks/useGroupView';
import { Icon } from './icons/Icon';
import { groupsLabel } from '../utils/groups';

interface GroupMenuProps {
  /** "hero" sits on the dark banner; "light" sits on a white page */
  variant?: 'hero' | 'light';
  className?: string;
  /** Where the list opens: under the middle of the button (default for hero) or its left edge */
  align?: 'center' | 'left';
}

/**
 * The selected parties' names as a button that opens a menu of parties with checkboxes:
 * tick one or more to show everyone in any of them, or All members.
 * Hidden when no groups exist.
 */
export const GroupMenu: React.FC<GroupMenuProps> = ({ variant = 'hero', className = '', align }) => {
  const { groups, selectedGroups, selectGroup, toggleGroup } = useGroupView();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (groups.length === 0) return null;

  const label = groupsLabel(selectedGroups);
  const allShown = selectedGroups.length === 0;

  const buttonClass =
    variant === 'hero'
      ? 'group-menu-button text-sm sm:text-base font-medium text-white/85 hover:text-white bg-white/10 hover:bg-white/20 border border-white/25 hover:border-white/40 backdrop-blur-sm'
      : 'group-menu-button text-sm sm:text-base font-semibold text-gray-800 bg-white ring-1 ring-gray-200 hover:ring-primary-300';

  const showEveryone = () => {
    selectGroup(null);
    setOpen(false);
  };

  const item = (active: boolean) =>
    `group-menu-item w-full flex items-center justify-between gap-3 px-4 py-3 text-left font-semibold transition ${
      active ? 'bg-primary-500 text-white' : 'text-gray-800 hover:bg-primary-50'
    }`;

  return (
    <div ref={ref} className={`group-menu relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`${buttonClass} inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition`}
      >
        {label}
        <svg className={`w-[0.7em] h-[0.7em] transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d="M5.3 7.3a1 1 0 011.4 0L10 10.6l3.3-3.3a1 1 0 111.4 1.4l-4 4a1 1 0 01-1.4 0l-4-4a1 1 0 010-1.4z" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className={`group-menu-list absolute z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-xl overflow-hidden text-base normal-case tracking-normal ${
            (align ?? (variant === 'hero' ? 'center' : 'left')) === 'center' ? 'left-1/2 -translate-x-1/2' : 'left-0'
          }`}
        >
          <p className="px-4 pt-3 pb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Show leaderboard for</p>
          <button role="menuitemradio" aria-checked={allShown} onClick={showEveryone} className={item(allShown)}>
            <span>All members</span>
            {allShown && <Icon name="check" />}
          </button>
          <p className="group-menu-hint px-4 pt-3 pb-1 text-xs text-gray-500">Tick one or more parties</p>
          {groups.map(group => {
            const active = selectedGroups.some(g => g.id === group.id);
            return (
              <button
                key={group.id}
                role="menuitemcheckbox"
                aria-checked={active}
                onClick={() => toggleGroup(group)}
                className={`group-menu-item w-full flex items-center gap-3 px-4 py-3 text-left font-semibold transition text-gray-800 hover:bg-primary-50 ${active ? 'is-checked' : ''}`}
              >
                <span
                  aria-hidden="true"
                  className={`group-menu-checkbox shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-md border-2 transition ${
                    active ? 'bg-primary-500 border-primary-500 text-white' : 'border-gray-300 bg-white'
                  }`}
                >
                  {active && <Icon name="check" size="0.85rem" />}
                </span>
                <span className="flex-1 min-w-0">
                  {group.emoji && <span className="mr-1">{group.emoji}</span>}
                  {group.name}
                  <span className="ml-1.5 opacity-60">{group.memberIds.length}</span>
                </span>
              </button>
            );
          })}
          {selectedGroups.length > 0 && (
            <div className="group-menu-done px-4 py-2 border-t border-gray-100 text-right">
              <button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-primary-600 hover:text-primary-700">
                Done
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
