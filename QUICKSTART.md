# Quick Start

Get your own copy running locally in about 10 minutes. For the full list of database files and edge functions, see the README's [Set up your own](README.md#set-up-your-own).

## 1. Database (5 minutes)

1. Sign up at [supabase.com](https://supabase.com) (free) and create a project
2. In **SQL Editor**, paste and run `supabase-schema.sql`
3. In **Authentication**, turn off "Allow new users to sign up" and add an Admin user (tick Auto Confirm), then run `supabase-add-roles.sql` (follow the steps at its top)

## 2. Configure (2 minutes)

1. In Supabase, **Project Settings → API**: copy the Project URL and the anon public key
2. `cp .env.example .env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`

## 3. Run (1 minute)

```bash
npm install
npm run dev
```

Open http://localhost:5173 and log in with username `admin` (or your full email).

## 4. Before you share it

- Run `supabase-lock-writes.sql` so only signed-in logins can change anything
- Run the player files and deploy the `players` function if friends will join with their own logins
- Settings → Event: set the countdown date. Settings → Songs: import the eligible songs. Settings → Players: make a join link
- Deploy the site (see [DEPLOYMENT.md](DEPLOYMENT.md)) and send the join link around

## Need help?

- **Setup in detail**: [SUPABASE_SETUP.md](SUPABASE_SETUP.md)
- **How to play**: [FAMILY_GUIDE.md](FAMILY_GUIDE.md)
- **How the code fits together**: [CLAUDE.md](CLAUDE.md)
