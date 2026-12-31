# Pocket Apps

A collection of small PWAs in vanilla JavaScript, served by GitHub Pages. No framework, no npm, no build step.

## Structure

```
index.html              Start menu. It reads apps.json.
apps.json               List of apps shown in the menu.
manifest.webmanifest    Manifest of the menu.
sw.js                   Service worker of the menu. It does not handle the apps.
assets/                 Style and script of the menu.
icons/                  Icons of the menu.
apps/<app-id>/          One folder for each app:
  index.html            The app.
  manifest.webmanifest  start_url and scope are "./".
  sw.js                 Service worker. Its scope is the app folder only.
  icons/                icon-192.png and icon-512.png.
tools/make_icons.py     Makes simple icons. Needs only Python 3.
tests/                  Tests of the app logic. They need only Node.js.
```

## Add an app

1. Copy `apps/gym-tracker/` to `apps/<new-id>/`.
2. Replace `index.html` with the new app.
3. In `manifest.webmanifest`, change `name`, `short_name` and `description`.
4. In `sw.js`, change `PREFIX` from `gym-tracker-` to `<new-id>-`.
5. Make the icons:
   ```bash
   python3 tools/make_icons.py apps/<new-id>/icons "#16a34a" dot
   ```
6. Add the app to `apps.json` and change `VERSION` in the root `sw.js`.

## Rules for each app

- **Storage keys must be unique.** All apps are on the same origin, so they share `localStorage` and IndexedDB. Start every key with the app id, for example `gym-tracker:state`.
- **Cache names must be unique.** A service worker deletes only the caches that start with its own app prefix.
- **Give the user a backup.** The browser can delete local data. Add JSON export and import.
- **Change `VERSION` in `sw.js`** when you publish a change.

## Run on your computer

Service workers need `http://localhost`, not `file://`.

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Run the tests

```bash
node --test tests/*.test.js
```

## Publish on Cloudflare Workers

`wrangler.jsonc` publishes the repository as static files. `.assetsignore` lists the files that stay out.

In the Cloudflare dashboard: **Workers & Pages → Create application**, then choose the GitHub repository. Leave **Build command** empty and **Deploy command** as `npx wrangler deploy`. The project name must be the same as `name` in `wrangler.jsonc`. Then each push to `main` publishes the site.

## Publish on GitHub Pages

```bash
git init -b main
git add .
git commit -m "First version"
gh repo create pocket-apps --private --source . --push
```

Then, on GitHub: **Settings → Pages → Source: Deploy from a branch → main / (root)**.

Note: GitHub Pages for a private repository needs GitHub Pro, Team or Enterprise.
