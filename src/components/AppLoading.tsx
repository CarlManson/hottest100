/**
 * Full-screen splash shown until the saved login (if any) has been checked, so a
 * signed-in Admin or Host never sees the logged-out page flash up first.
 * The same markup sits in index.html's #root so it also covers the time before
 * the script loads; keep the two in step.
 */
export function AppLoading() {
  return (
    <div className="app-loading" role="status" aria-label="Loading">
      <div className="app-loading-spinner" aria-hidden="true">
        <span className="app-loading-ring" />
        <span className="app-loading-bubble" />
        <span className="app-loading-bubble" />
        <span className="app-loading-bubble" />
      </div>
    </div>
  );
}
