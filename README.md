# CS310 Final Review Map

An editable mind map for exam review: big topic bubbles connect to smaller subtopic bubbles, and each subtopic opens a notes page for text and pictures. It is a single file, `index.html`, with no build step.

## Live site

https://andrewchen3019.github.io/cs310review/ (served by GitHub Pages from the `main` branch, root folder).

## Saving

The page picks the first of these that is available:

1. **Supabase**, once you connect and sign in (see below).
2. **The Claude artifact database**, when opened as a Claude artifact.
3. **This browser's local storage**, otherwise.

## Connect Supabase

1. In your Supabase project, open **SQL Editor**, paste `supabase/setup.sql` and press **Run**. This creates the `organizer` table with row-level security (each user sees only their own rows) and a public `organizer-images` bucket for pictures.
2. Open `index.html` in a normal browser tab. Double-clicking the file works, or host it on any static site.
3. Click **Supabase**, enter the project URL and the **anon / publishable** key (Project Settings → API), and press **Connect**. The page refuses `service_role` / secret keys.
4. Choose **Create account** the first time, or **Sign in**. If email confirmation is on, confirm by email and then sign in.

On first sign-in, the map you already have (and its pages) is copied into Supabase. After that, every change saves there automatically.

To skip step 3 on every device, you can put the URL and anon key in the `SUPABASE` constant near the bottom of `index.html`. The anon key is meant to be public, and the row-level security rules keep the data private.

The Claude artifact viewer blocks connections to outside sites, so Supabase saving does not work inside the artifact link.

## Saving pictures from sites that block copying (optional)

Browsers may only download a picture from another website if that site allows it, and most don't. The Edge Function in `supabase/functions/fetch-image` downloads the picture on Supabase's side instead and saves it into your own folder in the `organizer-images` bucket. It only works for signed-in users, refuses private network addresses, and accepts PNG, JPEG, GIF and WebP up to 10 MB.

Deploy it once, either way:

- **Dashboard:** Edge Functions → Deploy a new function → Via Editor. Name it `fetch-image`, paste in `supabase/functions/fetch-image/index.ts`, keep "Enforce JWT verification" on, and Deploy.
- **CLI:** run these from the repository folder. Your project ref is the part of your project URL before `.supabase.co`.

  ```bash
  npx supabase login
  npx supabase link --project-ref YOUR_PROJECT_REF
  npx supabase functions deploy fetch-image
  ```

After that, pasted pictures that a site blocks are saved through the function. Pictures that were only linked from another website get saved the next time you open their page. Until it's deployed, the page falls back to linking those pictures from their website.
