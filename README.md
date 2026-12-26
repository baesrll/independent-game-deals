# Independent Game Deals

Production-oriented Phase 1 starter for an independent PC and Xbox game-deals platform. Default currency: USD.

## What's implemented

- React + TypeScript + Vite frontend with responsive homepage and navigation.
- Supabase client integration.
- Initial PostgreSQL schema and Row Level Security policies.
- Real-data-only deal grid: it never inserts sample offers.
- Steam featured-storefront Edge Function that ingests actual returned featured items.
- Xbox provider adapter scaffold that refuses to fabricate data and requires a documented provider mapping.
- Coupon, price history, wishlist, alert, notification, and ingestion tables.

## Important source limitations

The Steam sync uses Steam's featured categories storefront response. It is not a full Steam catalog API and does not guarantee every sale or coupon. Verify current Steam terms and permitted use before production operation.

Xbox has no configured provider in this starter. Obtain an authorized Xbox catalog/affiliate feed and implement its documented response mapping in `supabase/functions/sync-xbox/index.ts`. Until then, Xbox deals correctly remain absent instead of showing invented offers.

Coupon verification is represented in the schema, but direct validation must use a retailer-authorized validation API/feed or an administrator's documented verification. Do not automate checkout or claim unverified codes work.

## Local setup

Requirements: Node.js 20+, npm, Supabase project, Supabase CLI.

1. Copy `.env.example` to `.env`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Install and run:

   ```bash
   npm install
   npm run dev
   ```

4. Apply the database migration:

   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```

5. Deploy the Steam function:

   ```bash
   supabase functions deploy sync-steam --no-verify-jwt
   ```

6. Set Edge Function secrets:

   ```bash
   supabase secrets set SYNC_SECRET="LONG_RANDOM_SECRET"
   supabase secrets set STEAM_COUNTRY="US"
   supabase secrets set STEAM_LANGUAGE="english"
   supabase secrets set ALLOWED_ORIGIN="https://YOUR_DOMAIN"
   ```

7. Trigger a Steam sync from a trusted server or administrator-only job:

   ```bash
   curl -X POST "https://YOUR_PROJECT_REF.supabase.co/functions/v1/sync-steam" \
     -H "Content-Type: application/json" \
     -H "x-sync-secret: LONG_RANDOM_SECRET"
   ```

   Do not put `SYNC_SECRET` in frontend code. A production deployment should trigger this function from a secured scheduler or CI secret store, not expose the secret to browsers.

8. Keep prices fresh: run `supabase/schedule.sql` in the SQL editor (syncs every 6 hours). Offers not listed for 24 hours are retired.

9. Publish the site: run `npm run build` and upload `dist/` to any static host (Netlify, Vercel, Cloudflare Pages), with the two `VITE_` variables set at build time.

### Cloudflare Pages

Connect the GitHub repository in the Cloudflare dashboard (Workers & Pages, then Pages with a Git repository) and set:

- Framework preset: Vite (or None)
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`

Then set the `ALLOWED_ORIGIN` Supabase secret to the site's address.

## Admin setup

After a trusted administrator has signed up, assign the role using the Supabase SQL editor:

```sql
insert into public.user_roles (user_id, role)
values ('AUTH_USER_UUID', 'admin')
on conflict (user_id) do update set role = 'admin';
```

The initial UI does not yet include account management or the admin console; those belong to subsequent phases.

## Production checklist

- Configure a custom domain and HTTPS.
- Set a restrictive `ALLOWED_ORIGIN`.
- Keep service-role and provider keys in Supabase secrets only.
- Enable the scheduler in `supabase/schedule.sql`.
- Confirm Steam terms and permitted use.
- Select an authorized Xbox data provider and implement its actual schema.
- Add rate limits, provider-specific retry/backoff, and alerting.
- Add retention policies for price history.
- Test RLS using anonymous, regular-user, and admin accounts.
- Add email provider and consent/unsubscribe workflow before sending marketing or price-alert email.
- Review affiliate disclosures and retailer link requirements.
- Do not advertise coupons as verified until a valid verification process is connected.

## Current phase boundaries

This is a working Phase 1 foundation, not a deployed production service. The site needs a configured Supabase project and successful Steam sync before live offers appear. Xbox ingestion, coupon validation, user notifications, price-alert processing, and admin UI are deliberately not represented as complete.
