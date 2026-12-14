# Nia Miah Studios: Website Version 1

**Owner:** Dr. Kimberly McLeod (pen name Nia Miah). Nia Miah Studios is a Creative Energy company.
**Brand:** Nia Miah Studios. "Black stories. Without limits." A Black-owned platform for independent storytelling, literary discovery, cinematic entertainment and creator support.

## Hard rules
- **Preserve the approved Concept Seven design** in `design/concept-seven/`. Do not redesign it. Keep these:
  - Colors: #101010 cinema black, #353535 charcoal, #EEE9E1 warm pearl, #69417B purple (#A875BD and #BA94CD as used in the files).
  - The typography, editorial layouts and 760px mobile breakpoints.
  - The original book covers in `design/covers/`.
- **New screens must look like they came from the same files.** Use the same CSS classes (hero, micro, action, pearl, books, plans, split, preview, etc.).
- **Do not purchase anything,** upgrade plans or activate payments or subscriptions without Kimberly's explicit approval.
- **Do not fabricate** authors, productions, reviews, testimonials or audience numbers. Label future features clearly ("not yet available").
- **Never expose private files publicly.** No manuscript uploads in V1.
- Kimberly dislikes over-explanation. Keep updates short.

## Infrastructure (current state, Dec 14 2026)
- **Domain:** niamiahstudios.com, registered at Vercel, Vercel DNS, team `drkmcleod-8747's projects` (team_WbUSSlCmHIqZ0rDxEtCObsML).
- **Hosting:** Vercel. Before production launch, confirm whether the team is on Hobby or Pro. Hobby is non-commercial only. Ask Kimberly before upgrading.
- **Supabase:** project `niamiahstudios`, ref `ddygighecgpfcgvvuwqc`, us-east-1, in org `ineedtherapy` (Pro plan). It's empty.
- **Never touch the other Supabase projects:** `ineedtherapy` (qroizygknxdjsstkezsf; also serves ineedcoaching bookings) and `sprixle` (vbnxmrwhdamevlbgrpsx; IRB pilot). Never put Nia Miah data in them.
- **Email:** Resend (free tier) for auth emails from niamiahstudios.com. Adding DNS records is fine; no paid plan.
- **Video:** YouTube unlisted links (embeds) for episodes and trailers in V1.

## Architecture
- Static HTML/CSS (from Concept Seven) plus vanilla JS plus supabase-js. No framework and no build step unless clearly needed.
- **Move the styles into one shared stylesheet.** The style block is identical across all 9 pages.
- **Covers:** replace the base64 images with files in `design/covers/`, optimized (WebP plus JPG fallback).
- **Templates:** `book.html?slug=`, `series.html?slug=`, `author.html?slug=` render from the database. Seed the 3 real books and the Courage Forlorn series as records. Season 1 has 4 episodes, with playback pending until Kimberly supplies links.

## V1 features
1. User registration and authentication. Email confirmation required, Cloudflare Turnstile on sign-up.
2. Author registration and author profiles.
3. Book submissions: title, synopsis, genre, cover upload (private bucket; image types only; size limit), external purchase links, trailer video link, and a **required rights attestation** (the author owns the rights and keeps the IP; timestamped).
4. Admin approval queue: approve or reject books, covers, trailers and profiles. Only approved content is public.
5. Series, season and episode management (admin). Free video playback via embed.
6. Basic first-party analytics: page views, plays, purchase-link clicks, sign-ups, membership interest. Filter bots. Show on an admin dashboard.
7. Membership interest registration: genres, selection preference, format. This **does not** take payment.
8. Authors must be able to take part without buying adaptation services.

## Data model (suggested)
profiles (role: reader / author / admin), authors, books (status: draft / pending / approved / rejected), book_links, trailers, series, seasons, episodes, membership_interest, events. Row Level Security on everything:
- The public reads approved content only.
- Authors edit only their own records.
- Only admins approve.

Future-ready only, not built: price/premium fields, a Pages credits ledger, payouts, subscriptions, print-on-demand (Lulu/Bookvault), recommendations.

## Open items for Kimberly
- Vercel plan (Hobby vs Pro).
- Admin login email(s).
- Retail purchase links for each book.
- Whether *Choosing Me* appears under a Dr. Kimberly McLeod author profile.
- Video links for Courage Forlorn episodes.
- Legal pages: Claude drafts Terms, Privacy and Author Submission Terms; Kimberly or an attorney reviews before launch.

## Build order
1. Port the design with shared CSS and cover files. Deploy a preview.
2. Database schema, RLS and storage. Run the Supabase security advisors.
3. Auth and author profiles.
4. Submissions and the admin queue.
5. Series and episodes, and playback.
6. Analytics, membership interest and legal pages.
7. Test every flow on mobile and desktop, then launch with Kimberly's approval.
