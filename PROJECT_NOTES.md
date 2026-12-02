# Developer Notes

These notes used to describe the first, single-browser version of the app (localStorage, no logins). They're out of date, so they've been replaced by:

- **[CLAUDE.md](CLAUDE.md)**: the current map of the code: data flow, database tables and rules, roles, scoring, every major screen, TV mode, alerts and edge functions
- **[CHANGELOG.md](CHANGELOG.md)**: every change, newest first
- **[CSS_DOCUMENTATION.md](CSS_DOCUMENTATION.md)**: class names and the SCSS library
- **[supabase/functions/README.md](supabase/functions/README.md)**: the edge functions

Quick commands:

```bash
npm run dev      # dev server at http://localhost:5173
npm run build    # type check + production build
npm run lint     # ESLint
npm test         # Vitest
```
