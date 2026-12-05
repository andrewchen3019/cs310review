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
