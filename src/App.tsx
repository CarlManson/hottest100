import { useState, useEffect, useLayoutEffect, useRef, useCallback, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ROLE_LABELS } from './utils/auth';
import { PublicHome } from './components/PublicHome';
import { lazyScreen } from './utils/lazyScreen';

// Home is in the main bundle. Every other screen loads the first time someone opens it,
// so visitors on a phone don't download the Admin and Host screens.
const TVMode = lazyScreen(() => import('./components/TVMode'), 'TVMode');
const VotingInterface = lazyScreen(() => import('./components/VotingInterface'), 'VotingInterface');
const PartyManager = lazyScreen(() => import('./components/PartyManager'), 'PartyManager');
const Explorer = lazyScreen(() => import('./components/Explorer'), 'Explorer');
const CountdownEntry = lazyScreen(() => import('./components/CountdownEntry'), 'CountdownEntry');
const Leaderboard = lazyScreen(() => import('./components/Leaderboard'), 'Leaderboard');
const DetailedBreakdown = lazyScreen(() => import('./components/DetailedBreakdown'), 'DetailedBreakdown');
const Settings = lazyScreen(() => import('./components/Settings'), 'Settings');
const Archive = lazyScreen(() => import('./components/Archive'), 'Archive');
import { PrivacyModal } from './components/PrivacyModal';
import { AlertsBellButton, AlertsPanel } from './components/AlertsPanel';
import { useIsMobile } from './hooks/useIsMobile';
import { InstallBar, FooterInstall } from './components/InstallBar';
import { useResultNotifications } from './utils/useResultNotifications';
import { useCountdownSettings, useCountdownDateReached } from './hooks/useCountdownSettings';
import { brand } from './config/brand';
import { Icon } from './components/icons/Icon';
import { AppLoading } from './components/AppLoading';
import { JoinModal } from './components/JoinModal';
import { PasswordInput } from './components/PasswordInput';
import { useFirstScreenReady } from './hooks/useFirstScreenReady';
import { useGroupView } from './hooks/useGroupView';
import { useMyMateForLogin } from './hooks/useMyMate';
import type { ExplorerJob } from './components/Explorer';
import { useExplorerAvailable } from './hooks/useExplorerList';
import { useGuestCarry } from './hooks/useGuestCarry';
import { hasOwnPicks } from './utils/hasOwnPicks';

/** Pages anyone can open without logging in */
const isPublicTab = (tab: Tab) => tab === 'home' || tab === 'tv' || tab === 'explorer';
type Tab = 'home' | 'tv' | 'explorer' | 'voting' | 'parties' | 'countdown' | 'leaderboard' | 'detailed-breakdown' | 'settings' | 'archive';

function AppContent() {
  const { archives, songs, countdownResults, hottest200Results, familyMembers, loading, refreshMates } = useApp();
  const { selectGroup } = useGroupView();
  // Single instance so each reveal notifies once, whichever page is open
  const { countdownDate } = useCountdownSettings();
  const notifications = useResultNotifications(songs, countdownResults, hottest200Results, familyMembers, countdownDate, !loading);
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const { ready: authReady, role, isAdmin, isStaff, isPlayer, username: loginName, isSignedIn: isAuthenticated, userId, signIn, signOut } = useAuth();

  useMyMateForLogin(familyMembers);
  const firstScreenReady = useFirstScreenReady(authReady, loading);
  const [showLoginModal, setShowLoginModal] = useState(false);
  // Where to go after logging in: Home, or Mates & Picks when the login came from "Add you and your mates"
  // (still Home if one of their mates already has picks)
  const [loginNext, setLoginNext] = useState<Tab | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [homeScrolled, setHomeScrolled] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  // Song alerts are offered on phones and tablets only
  const isMobile = useIsMobile();
  const showAlerts = isMobile;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  // Join screen for new players. A join link (?join=CODE) opens it with the code filled in.
  const [joinCode] = useState(() => new URLSearchParams(window.location.search).get('join') ?? '');
  const [showJoin, setShowJoin] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  useEffect(() => {
    if (!authReady || !joinCode) return;
    // Take the code out of the address bar so it isn't shared by accident
    const params = new URLSearchParams(window.location.search);
    params.delete('join');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
     
    if (!isAuthenticated) setShowJoin(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady]);

  const hasArchives = archives.length > 0;
  const explorerAvailable = useExplorerAvailable();
  const [explorerJob, setExplorerJob] = useState<ExplorerJob | null>(null);
  const explorerJobTaken = useCallback(() => setExplorerJob(null), []);
  const guestCarry = useGuestCarry(songs, explorerAvailable);

  // The Admin always sees Countdown and Leaderboard. For the Host they stay out of the menu
  // until the countdown starts (date reached or first result entered); #countdown and
  // #leaderboard still open for testing, and Settings → Event links to them.
  const countdownDateReached = useCountdownDateReached();
  const countdownUnderway = countdownDateReached || countdownResults.length > 0 || hottest200Results.length > 0;
  const showCountdownTab = isAdmin || countdownUnderway || activeTab === 'countdown';
  const showLeaderboardTab = isAdmin || countdownUnderway || activeTab === 'leaderboard' || activeTab === 'detailed-breakdown';

  // Get tab from URL hash
  const getTabFromHash = (): Tab => {
    const hash = window.location.hash.slice(1);
    // The old Dashboard page was retired; send old #dashboard links to home
    if (hash === 'dashboard') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#home`);
      return 'home';
    }
    const validTabs: Tab[] = ['home', 'tv', 'explorer', 'voting', 'parties', 'countdown', 'leaderboard', 'detailed-breakdown', 'settings', 'archive'];
    return validTabs.includes(hash as Tab) ? (hash as Tab) : 'home';
  };

  const updateHash = (tab: Tab) => {
    window.location.hash = tab;
  };

  // Once the saved login (if any) has been checked, open the page in the URL
  // (before paint, so Home doesn't flash up on the way to #voting or #tv)
  useLayoutEffect(() => {
    if (!authReady) return;
    const tabFromHash = getTabFromHash();
    if (isPublicTab(tabFromHash) || isAuthenticated) {
      setActiveTab(tabFromHash);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady]);

  // Logged out (here or in another tab): leave pages that need a login
  useEffect(() => {
    if (authReady && !isAuthenticated && !isPublicTab(activeTab)) {
      setActiveTab('home');
      updateHash('home');
    }
  }, [authReady, isAuthenticated, activeTab]);

  // Players have no Settings, Parties or Countdown entry (their parties are on Mates & Picks)
  useEffect(() => {
    if (isPlayer && (activeTab === 'settings' || activeTab === 'parties' || activeTab === 'countdown')) {
      setActiveTab('voting');
      updateHash('voting');
    }
  }, [isPlayer, activeTab]);

  // Explorer stays out of the way until its database part is in (supabase-add-explorer.sql)
  useEffect(() => {
    if (isAuthenticated && activeTab === 'explorer' && explorerAvailable === false) {
      setActiveTab('voting');
      updateHash('voting');
    }
  }, [isAuthenticated, activeTab, explorerAvailable]);

  // Listen for hash changes (back/forward buttons)
  useEffect(() => {
    const handleHashChange = () => {
      const tab = getTabFromHash();
      if (isPublicTab(tab) || isAuthenticated) {
        setActiveTab(tab);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [isAuthenticated]);

  const handleLogin = (alreadyPicked: boolean) => {
    const next = alreadyPicked ? 'home' : loginNext ?? 'home';
    setActiveTab(next);
    updateHash(next);
    setLoginNext(null);
  };

  const handleLogout = async () => {
    await signOut();
    setActiveTab('home');
    updateHash('home');
  };

  const closeLoginModal = () => {
    setShowLoginModal(false);
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setLoginError('');
  };

  // Close the dropdown menu when someone taps or clicks outside it, or presses Escape.
  // The menu button is left out so its own toggle still works.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || menuButtonRef.current?.contains(target)) return;
      setMobileMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleTabClick = (tab: Tab) => {
    if (isPublicTab(tab)) {
      setActiveTab(tab);
      updateHash(tab);
    } else if (!isAuthenticated) {
      setShowLoginModal(true);
    } else {
      setActiveTab(tab);
      updateHash(tab);
    }
    setMobileMenuOpen(false); // Close mobile menu after tab selection
  };

  // The single source for the menu on every screen size. Visitors see only the public items;
  // `right` items sit on the right of the desktop bar.
  type MenuItem = { tab: Tab; label: React.ReactNode; show: boolean; right?: boolean; className?: string };
  const menuItems: MenuItem[] = [
    { tab: 'home', label: 'Home', show: true },
    { tab: 'explorer', label: 'Song Explorer', show: explorerAvailable === true && songs.length > 0 },
    { tab: 'voting', label: 'Mates & Picks', show: isAuthenticated },
    { tab: 'parties', label: 'Parties', show: isStaff },
    { tab: 'countdown', label: 'Countdown', show: isStaff && showCountdownTab },
    { tab: 'leaderboard', label: 'Leaderboard', show: isAuthenticated && showLeaderboardTab },
    { tab: 'archive', label: 'Archive', show: isAuthenticated && hasArchives, right: true },
    { tab: 'tv', label: <><Icon name="tv" /> TV Mode</>, show: true, right: true, className: 'nav-tv-link' },
    { tab: 'settings', label: 'Settings', show: isStaff, right: true },
  ];

  const renderMenuItem = (item: MenuItem) => item.show && (
    <button
      key={item.tab}
      onClick={() => handleTabClick(item.tab)}
      className={`menu-link ${item.className ?? ''} ${activeTab === item.tab && item.tab !== 'tv' ? 'active' : ''}`}
    >
      {item.label}
    </button>
  );

  // Home: the header sits over the top of the page, see-through, so the album art runs up behind it
  // (_home.scss). The page needs the header's and menu bar's heights to clear them, and the menu bar
  // goes solid and sticks to the top once the header has scrolled away.
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (activeTab !== 'home' || !shell) return;
    const measure = () => {
      const header = headerRef.current?.offsetHeight ?? 0;
      // The desktop bar (signed in, 1024px and up) takes room; the phone dropdown opens over the page
      const bar = isAuthenticated && window.matchMedia('(min-width: 64rem)').matches ? navRef.current?.offsetHeight ?? 0 : 0;
      shell.style.setProperty('--home-header-h', `${header}px`);
      shell.style.setProperty('--home-top', `${header + bar}px`);
      setHomeScrolled(window.scrollY > header);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (headerRef.current) observer.observe(headerRef.current);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      setHomeScrolled(false);
    };
  }, [activeTab, isAuthenticated, firstScreenReady]);

  // Until the login is checked and the first screen's data is in, show the splash rather than
  // a half-loaded page (logged-out menu, empty hero, swapped fonts)
  if (!firstScreenReady) return <AppLoading />;

  return (
      <div ref={shellRef} className={`app-shell min-h-screen ${activeTab === 'home' ? 'is-home' : activeTab === 'explorer' ? 'is-explorer' : ''} ${homeScrolled ? 'is-scrolled' : ''}`}>
        {/* Hide header for TV mode */}
        {activeTab !== 'tv' && (
        <header
          ref={headerRef}
          className="site-header header-with-banner"
          style={{ '--banner-image': `url(${brand.images.background})` } as React.CSSProperties}
        >
          <div className="max-w-7xl mx-auto px-6 py-6 relative">
            <img
              className="logo cursor-pointer"
              style={showAlerts ? { width: 'calc(100% - 110px)' } : undefined}
              src={brand.images.logo}
              alt={`${brand.appName} logo`}
              onClick={() => handleTabClick('home')}
            />
            {/* Seaweed in the header - desktop only */}
            {brand.images.mascot && <img className="banner-right hidden lg:block pointer-events-none" src={brand.images.mascot} alt="" />}
            {/* Mobile buttons: song alerts and the menu, vertically centred */}
            <div className="header-buttons absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
              {showAlerts && <AlertsBellButton notifications={notifications} onClick={() => { setMobileMenuOpen(false); setAlertsOpen(true); }} />}
              <button
                ref={menuButtonRef}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden p-2 rounded-lg bg-white/20 hover:bg-white/30 transition"
                aria-label="Toggle menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="main-menu"
              >
                <svg
                  className="w-6 h-6 text-white"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  {mobileMenuOpen ? (
                    <path d="M6 18L18 6M6 6l12 12" />
                  ) : (
                    <path d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </header>
        )}

        {/* Hide nav menu for TV mode */}
        {activeTab !== 'tv' && (isAuthenticated || mobileMenuOpen) && (
          <nav ref={navRef} id="main-menu" className="sticky top-0 z-10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              {/* One menu for every screen size: a dropdown column on mobile, a bar on desktop.
                  Desktop visitors have no menu (the footer and hero keep a Log in link). */}
              <div ref={menuRef} className={`site-menu ${mobileMenuOpen ? 'is-open' : ''} ${isAuthenticated ? '' : 'is-visitor'}`}>
                {menuItems.filter(item => !item.right).map(renderMenuItem)}
                {/* Pinned to the far right on desktop; part of the column on mobile */}
                <div className="nav-right">
                  {menuItems.filter(item => item.right).map(renderMenuItem)}
                  {isAuthenticated ? (
                    <button onClick={() => { setMobileMenuOpen(false); handleLogout(); }} className="menu-link menu-auth">
                      Log out{role ? ` (${isPlayer ? loginName : ROLE_LABELS[role]})` : ''}
                    </button>
                  ) : (
                    <button onClick={() => { setMobileMenuOpen(false); setShowLoginModal(true); }} className="menu-link menu-auth">
                      Log in
                    </button>
                  )}
                </div>
              </div>
            </div>
          </nav>
        )}

        <main>
          <Suspense fallback={<div className="screen-loading" role="status" aria-label="Loading" />}>
          {activeTab === 'home' && <PublicHome
            belowHero={<InstallBar />}
            showTvButton={!isAuthenticated}
            onLoginClick={isAuthenticated ? undefined : () => { setLoginNext('voting'); setShowLoginModal(true); }}
            onJoinClick={isAuthenticated ? undefined : () => setShowJoin(true)}
            onVoteClick={() => handleTabClick('voting')}
            onExploreClick={explorerAvailable && songs.length > 0 ? () => { handleTabClick('explorer'); window.scrollTo(0, 0); } : undefined}
          />}
          {activeTab === 'tv' && <TVMode />}
          {/* Keyed by login, so a visitor's list and an account's never mix on screen */}
          {activeTab === 'explorer' && explorerAvailable && (isAuthenticated ? guestCarry.ready : !userId) && (
            <Explorer key={userId ?? 'visitor'} carried={guestCarry.carried} job={explorerJob} onJobTaken={explorerJobTaken} onLoginClick={() => { setLoginNext('explorer'); setShowLoginModal(true); }} />
          )}
          {activeTab === 'voting' && isAuthenticated && <VotingInterface explorerCarried={guestCarry.carried} onExplorer={(job) => { setExplorerJob(job); handleTabClick('explorer'); window.scrollTo(0, 0); }} />}
          {/* The same party editor as on Mates & Picks */}
          {activeTab === 'parties' && isStaff && <div className="parties-page max-w-6xl mx-auto p-3 sm:p-6"><PartyManager /></div>}
          {activeTab === 'countdown' && isStaff && <CountdownEntry />}
          {activeTab === 'leaderboard' && isAuthenticated && <Leaderboard />}
          {activeTab === 'detailed-breakdown' && isAuthenticated && <DetailedBreakdown />}
          {activeTab === 'settings' && isStaff && <Settings onManageParties={() => { handleTabClick('parties'); window.scrollTo(0, 0); }} />}
          {activeTab === 'archive' && isAuthenticated && hasArchives && <Archive />}
          </Suspense>
        </main>

        {showAlerts && activeTab !== 'tv' && (
          <AlertsPanel notifications={notifications} members={familyMembers} open={alertsOpen} onClose={() => setAlertsOpen(false)} />
        )}

        {/* Login Modal - Shown when trying to access protected tabs */}
        {showLoginModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-8">
              <h3 className="text-2xl font-bold mb-4 text-gray-800">Log in</h3>
              <p className="text-gray-600 mb-6">{loginNext
                ? 'Log in with the username you joined with. New here? Join with the code from whoever runs your Fairest 100.'
                : 'Log in to pick your songs. Anyone can follow along without logging in.'}</p>
              <form onSubmit={async (e) => {
                e.preventDefault();
                setSigningIn(true);
                setLoginError('');
                const error = await signIn(username, password);
                const alreadyPicked = !error && loginNext === 'voting' && await hasOwnPicks();
                setSigningIn(false);
                if (error) {
                  setLoginError(error);
                  setPassword('');
                } else {
                  closeLoginModal();
                  handleLogin(alreadyPicked);
                }
              }} className="space-y-4">
                <div>
                  <label htmlFor="modal-username" className="block text-sm font-semibold text-gray-700 mb-2">
                    Username
                  </label>
                  <input
                    type="text"
                    id="modal-username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-primary-500 focus:outline-none transition"
                    placeholder="Enter username"
                    autoComplete="username"
                    autoCapitalize="none"
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <label htmlFor="modal-password" className="block text-sm font-semibold text-gray-700 mb-2">
                    Password
                  </label>
                  <PasswordInput
                    id="modal-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    shown={showPassword}
                    onShownChange={setShowPassword}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    required
                  />
                </div>

                {loginError && (
                  <div className="bg-red-50 border-2 border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                    {loginError}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={signingIn}
                    className="flex-1 bg-gradient-to-r from-primary-500 to-secondary-500 text-white font-bold py-3 px-6 rounded-lg hover:from-primary-600 hover:to-secondary-600 transition shadow-lg disabled:opacity-60"
                  >
                    {signingIn ? 'Logging in…' : 'Login'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { closeLoginModal(); setLoginNext(null); }}
                    className="flex-1 bg-gray-300 text-gray-700 py-3 rounded-lg hover:bg-gray-400 transition font-bold"
                  >
                    Cancel
                  </button>
                </div>
                <p className="text-sm text-gray-600 text-center">
                  New here?{' '}
                  <button type="button" onClick={() => { closeLoginModal(); setShowJoin(true); }} className="underline font-semibold text-primary-600">
                    Join with a code
                  </button>
                  <br />
                  Forgot your password? Ask whoever runs your Fairest 100 to reset it.
                </p>
              </form>
            </div>
          </div>
        )}

        {showJoin && (
            <JoinModal
              initialCode={joinCode}
              onClose={() => setShowJoin(false)}
              onLoginInstead={() => { setShowJoin(false); setLoginNext('voting'); setShowLoginModal(true); }}
              onJoined={(groupId) => {
                setShowJoin(false);
                // Their own mate was made by the players function: fetch it now rather than wait for realtime.
                // Then show their link's party on Home and Who's playing (a hidden one only arrives with this fetch).
                void refreshMates().then((parties) => {
                  const party = groupId ? parties.find((g) => g.id === groupId) : undefined;
                  if (party) selectGroup(party);
                });
                setActiveTab('voting');
                updateHash('voting');
              }}
            />
        )}

        {showPrivacy && <PrivacyModal onClose={() => setShowPrivacy(false)} />}

        {/* Hide footer for TV mode */}
        {activeTab !== 'tv' && (
        <footer className="site-footer mt-6 sm:mt-12 py-8">
          <div className="max-w-7xl mx-auto px-6 text-center text-white text-sm">
            <p className="font-semibold">{brand.appName}: {brand.tagline}</p>
            <p className="mt-2 text-white/90 text-xs">
              Open source project • Made by Carl Manson,{' '}
              <a href="https://axiom.com.au" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
                Axiom
              </a>{' '}
              • © {new Date().getFullYear()}
            </p>
            <div className="mt-4 space-y-2">
              <FooterInstall />
              {/* Settings and Log in / Log out live in the menu; desktop visitors have no menu, so they keep a footer link */}
              {isAuthenticated ? (
                role && <p className="footer-role text-white/80">Logged in as {isPlayer ? loginName : ROLE_LABELS[role]}</p>
              ) : (
                <div className="hidden lg:block">
                  <button
                    onClick={() => setShowLoginModal(true)}
                    className="text-white/90 hover:text-white underline font-medium"
                  >
                    Log in
                  </button>
                </div>
              )}
              <p>
                <button type="button" onClick={() => setShowPrivacy(true)} className="footer-privacy underline font-medium">
                  Privacy policy
                </button>
              </p>
            </div>
            <div className="mt-4 text-white/70 text-xs max-w-2xl mx-auto">
              <p><strong>Before You Start Whinging:</strong> Righto, settle down. Here's the deal. We are not the ABC. We are not Triple J. We're just a bunch of legends who finally realized that trying to update a bloody spreadsheet with greasy sausage-roll fingers is a sh*t idea.</p>
              <p>I built this so we can figure out who picked the best bangers without fighting over who broke the formulas or deleted the rows by accident.</p>
              <p>This is 100% unofficial. If you try to sue me over this, the only thing you're getting is a kick up the arse and a face full of flies.</p>
              <p>Play fair, don't be a d*ckhead, and turn the volume up.</p>
            </div>
          </div>
        </footer>
        )}
      </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </AuthProvider>
  );
}

export default App;
