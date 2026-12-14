# NiaMiahStudios.com

The static site for Nia Miah Studios (Concept Seven design), with Supabase handling sign-in, data and storage.

- No build step: Vercel serves this folder as-is (`vercel.json` sets clean URLs and security headers).
- `js/config.js` holds only the public, publishable Supabase key. Row Level Security protects all data.
- Database: Supabase project `niamiahstudios` (ref ddygighecgpfcgvvuwqc).
