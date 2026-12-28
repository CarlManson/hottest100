import React, { useEffect, useRef } from 'react';
import { Icon } from './icons/Icon';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="privacy-section mt-6">
    <h3 className="text-lg sm:text-xl font-bold text-gray-800 mb-2">{title}</h3>
    <div className="space-y-2 text-gray-700">{children}</div>
  </section>
);

/** Linked in the footer and open to everyone. Keep it true: update it when the site stores or shares something new. */
export const PrivacyModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // A native dialog traps focus, closes on Escape and hands focus back to the footer link
  useEffect(() => {
    dialogRef.current?.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => { if (e.target === dialogRef.current) dialogRef.current.close(); }}
      aria-labelledby="privacy-title"
      className="privacy-modal m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain bg-white rounded-xl shadow-2xl p-0 backdrop:bg-black/50"
    >
      <div className="p-5 sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <h2 id="privacy-title" className="text-2xl font-bold text-gray-800">Privacy policy</h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="shrink-0 w-10 h-10 -mt-1 -mr-2 rounded-full text-gray-600 hover:bg-gray-100 transition"
            aria-label="Close"
          >
            <Icon name="close" />
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-600">Last updated 28 December 2026</p>

        <p className="mt-4 text-gray-700">
          The short version: we want your votes, not your life story. You pick a username and a password, you pick
          your songs, and that's about it. We never ask for your email, phone number, address or date of birth.
          There are no ads and no tracking, and we don't sell anything to anyone.
        </p>

        <div className="privacy-password mt-6 p-4 bg-amber-50 border-2 border-amber-200 rounded-lg text-amber-900">
          <h3 className="text-lg font-bold mb-1">Don't use your normal password</h3>
          <p>
            Nothing in your account says who you are, unless you put it there. Still, don't be dumb and log in with
            the same password you use for your email or your bank. Make up a new one just for here. Who knows what
            some notorious pr*ck could do with even that small amount of info.
          </p>
        </div>

        <Section title="What we keep">
          <ul className="list-disc pl-5 space-y-2">
            <li><strong>Your login:</strong> the username you choose and a scrambled (hashed) copy of your password. Nobody here can read your password, only reset it.</li>
            <li><strong>Your game:</strong> the name you go by, your votes, your winner tip, your parties, any mates you add, and any missing songs you add to the list.</li>
            <li><strong>Your Song Explorer list, if you're logged in:</strong> the songs you've saved, their order, the ones you've locked in place or rejected, which clips you've listened to and your Face-off picks. The site only ever shows it to you, though whoever runs the database could look it up.</li>
            <li><strong>A picture, if you add one:</strong> a photo or a cartoon. Totally optional.</li>
            <li><strong>Song alerts, if you turn them on:</strong> the address your phone gives us to send alerts to, and which mate you said you are. Turning alerts off deletes it.</li>
            <li><strong>Wrong join codes:</strong> if you enter one, we note your IP address and the time, so nobody can sit there guessing codes.</li>
          </ul>
        </Section>

        <Section title="Using Song Explorer without logging in">
          <p>
            You don't need an account, and we don't get your list. The songs you save, what you've listened to and your
            Face-off picks stay in your browser, on that device. Clear your browser's data for this site and they're gone.
          </p>
          <p>
            If you log in or join on that browser later, the list moves to your account and comes off the device. On a
            shared device, that means it goes to whoever logs in next.
          </p>
        </Section>

        <Section title="What everyone can see">
          <p>
            It's a scoreboard, so the game part is public: names, pictures, votes, winner tips, parties, scores and AI
            write-ups. Your username and password aren't shown to other players. Want to stay a mystery? Use a nickname and skip the photo.
          </p>
          <p>
            The exception is a hidden party. Only people logged in and in that party, plus whoever runs the site, can see
            it and its mates. Anyone who's also in a party that isn't hidden can still be seen by everyone.
            If someone who can see a hidden party casts it to a TV, that TV can show it for up to 3 days.
          </p>
          <p>Adding mates? Check they're happy with the name and picture you give them.</p>
        </Section>

        <Section title="Who else is involved">
          <ul className="list-disc pl-5 space-y-2">
            <li><strong>Supabase</strong> stores the logins and game data, and <strong>GitHub</strong> hosts the site.</li>
            <li><strong>Anthropic</strong> makes the AI nicknames and write-ups. When someone taps generate, it gets that mate's name and song picks. It also stores our private backups, made with its Claude app.</li>
            <li><strong>Google</strong> supplies TV casting, and <strong>the ABC</strong> supplies the album art and song clips.</li>
            <li><strong>Your phone or browser maker</strong> (such as Apple or Google) delivers song alerts, if you turn them on.</li>
            <li><strong>Spotify</strong> only hears from you if you tap a song's Spotify link or turn on its player. The player then loads from Spotify each time you open a song, until you hide it, and Spotify can tell it's you if you're logged in there. We send it nothing ourselves.</li>
          </ul>
          <p>Like any website, these services see your IP address when your device talks to them, and may keep their own logs.</p>
        </Section>

        <Section title="On your device">
          <p>
            We don't use cookies. Your browser remembers a few things so the site works, like keeping you logged in, which
            mate you are, which party you're looking at, any Song Explorer list you made without logging in, and whether you turned on Spotify's player. Clearing your browser's data for this site wipes them.
          </p>
        </Section>

        <Section title="How long we keep it, and getting rid of it">
          <p>
            When a season wraps up, its names, votes, results and AI write-ups go into the archive so the bragging
            rights last forever. Logins stay so you can come back next year. Some join links remove your login and
            mates if you haven't made at least two picks within 6 hours, or 48 hours if you've saved 10 or more songs in
            Song Explorer. Song Explorer lists aren't archived. They're wiped when the season wraps up, or when your login is deleted.
          </p>
          <p>
            We take a private backup every week, with usernames, mates, picks and Song Explorer lists but never
            passwords. Something you delete can stay in older backups.
          </p>
          <p>
            On Mates &amp; Picks you can delete the mates you added, and change your votes until the countdown starts.
            To have your login deleted, or your name taken out of anything, ask whoever gave you your join link.
          </p>
        </Section>

        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="mt-8 w-full bg-gradient-to-r from-primary-500 to-secondary-500 text-white font-bold py-3 px-6 rounded-lg hover:from-primary-600 hover:to-secondary-600 transition shadow-lg"
        >
          Got it
        </button>
      </div>
    </dialog>
  );
};
