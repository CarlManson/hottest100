import type React from 'react';
/** Props that make a non-button element open a mate's picks on click, Enter or Space */
export const openMateProps = (open: () => void) => ({
  role: 'button' as const,
  tabIndex: 0,
  onClick: open,
  onKeyDown: (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
  },
});
