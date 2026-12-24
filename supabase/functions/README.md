# Supabase Edge Functions Setup

This directory contains the app's Supabase Edge Functions:

| Function | What it does | Deploy |
|---|---|---|
| `players` | Join links: makes player logins from a join code; Admin actions for join links and their limits, password resets, deleting logins, moving mates | `supabase functions deploy players --no-verify-jwt` |
| `generate-profile` | AI nicknames and music-taste write-ups (Admin/Host any mate, players their own); needs `ANTHROPIC_API_KEY` | `supabase functions deploy generate-profile` |
| `send-push` | Song alerts to phones while the app is closed (web push) | `supabase functions deploy send-push` |
| `triplej-countdown` | Reads triple j's countdown for auto-fill, main Hottest 100 page first, then the year's results pages (Admin/Host only) | `supabase functions deploy triplej-countdown` |

`_shared/` holds code used by more than one function (and by the app's tests): `fetchAllRows.ts` (pages past the 1,000-row API cap) and `pushPlan.ts` (which alerts to send).

On the live project, `generate-profile` and `send-push` (the functions in `supabase/config.toml`) also deploy when a change is merged to `main`, through Supabase's GitHub link. `players` and `triplej-countdown` don't, so deploy those by hand after changing them.

## Prerequisites

1. Install the Supabase CLI:
```bash
brew install supabase/tap/supabase
```

2. Login to Supabase CLI:
```bash
supabase login
```

## Deploying the Profile Generator Function

### 1. Link your Supabase project

First, link your local project to your Supabase project:

```bash
supabase link --project-ref YOUR_PROJECT_REF
```

You can find your project ref in your Supabase project URL:
`https://YOUR_PROJECT_REF.supabase.co`

### 2. Set the Anthropic API key as a secret

The edge function needs your Anthropic API key stored as a secret in Supabase:

```bash
supabase secrets set ANTHROPIC_API_KEY=your_anthropic_api_key_here
```

Replace `your_anthropic_api_key_here` with your actual Anthropic API key.

### 3. Deploy the function

Deploy the generate-profile function:

```bash
supabase functions deploy generate-profile
```

### 4. Verify deployment

You can test the function is working by checking the Supabase Dashboard:
- Go to your project in https://supabase.com/dashboard
- Navigate to Edge Functions
- You should see `generate-profile` listed
- Click on it to view logs and test

## Testing locally (Optional)

To test the function locally before deploying:

```bash
# Start the local Supabase stack
supabase start

# Serve the function locally
supabase functions serve generate-profile --env-file .env.local
```

Create a `.env.local` file in the root with:
```
ANTHROPIC_API_KEY=your_anthropic_api_key_here
```

## Troubleshooting

### Function not responding
- Check the Edge Function logs in Supabase Dashboard
- Verify the ANTHROPIC_API_KEY secret is set correctly

### CORS errors
- The function includes CORS headers for `Access-Control-Allow-Origin: *`
- If you need to restrict origins, update the CORS headers in `generate-profile/index.ts`

### API key errors
- Verify your Anthropic API key is valid
- Check you have sufficient credits in your Anthropic account
- Confirm the secret is set: `supabase secrets list`

## Song alerts with the app closed (`send-push`)

Phones that turn on song alerts also subscribe to web push, so alerts arrive even when Fairest 100 is closed.
The Admin/Host browser calls `send-push` after each countdown change; the function reads the countdown,
works out what's new (`_shared/pushPlan.ts`, tested in `src/utils/pushPlan.test.ts`) and sends each alert once
(`push_log` remembers what went out).

1. Run `supabase-add-push.sql` in the SQL Editor (tables `push_subscriptions`, `push_log` and two functions phones use to subscribe)
2. Nothing to set for keys: the function makes a VAPID key pair on first use and keeps it in the `push_config` row
   (service role only). Phones ask it for the public key (`{ action: 'public-key' }`). Supabase secrets
   `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` override the stored pair if set.
3. `supabase functions deploy send-push`

Until all three are done the app quietly falls back to in-app alerts (only while the app is open in the background).
