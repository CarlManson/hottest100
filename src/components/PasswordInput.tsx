import React from 'react';

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Password readable on screen. Held by the form, so two boxes can show and hide together */
  shown: boolean;
  onShownChange: (shown: boolean) => void;
}

/** A password box with a Show/Hide button at its right end */
export const PasswordInput: React.FC<PasswordInputProps> = ({ shown, onShownChange, className = '', ...inputProps }) => (
  <div className="password-input relative">
    <input
      {...inputProps}
      type={shown ? 'text' : 'password'}
      className={`w-full pl-4 pr-20 py-3 rounded-lg border-2 border-gray-200 focus:border-primary-500 focus:outline-none transition ${className}`}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
    />
    <button
      type="button"
      // Keeps the cursor in the box, so a phone's keyboard stays up
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onShownChange(!shown)}
      className="password-toggle absolute inset-y-0 right-0 px-4 text-sm font-semibold text-primary-600 rounded-lg"
      aria-label={shown ? 'Hide password' : 'Show password'}
    >
      {shown ? 'Hide' : 'Show'}
    </button>
  </div>
);
