import React, { useEffect, useRef } from 'react';
import { Icon } from './icons/Icon';

/** Explorer's popups: a sheet from the bottom on phones, a centred box on bigger screens */
export const ExplorerSheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  // A native dialog traps focus, closes on Escape and hands focus back to the button that opened it
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog?.open) dialog?.showModal();
    const page = document.documentElement.style;
    const before = page.overflow; // already hidden when this opens over Face-off
    page.overflow = 'hidden';
    return () => { page.overflow = before; };
  }, []);

  return (
    <dialog
      ref={ref}
      className="explorer-sheet"
      aria-labelledby="explorer-sheet-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
    >
      <div className="explorer-sheet-body">
        <div className="explorer-sheet-header">
          <h3 id="explorer-sheet-title" className="explorer-sheet-title">{title}</h3>
          <button type="button" className="explorer-icon-button" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
};
