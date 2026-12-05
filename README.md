# Cricket Verse 2027

A single-page IPL auction and hand-cricket game. Everything (code, logos, player photos, flags) is inside `index.html`.

## Deploy on GitHub Pages
1. Create a new repository on GitHub (public).
2. Upload all files from this folder (`index.html`, `.nojekyll`, `README.md`) to the repository root.
3. Go to **Settings > Pages**.
4. Under **Build and deployment**, set **Source** to "Deploy from a branch".
5. Choose branch `main` and folder `/ (root)`, then click **Save**.
6. Wait 1 to 2 minutes. Your site will be at `https://<your-username>.github.io/<repository-name>/`.

## Notes
- Multiplayer uses PeerJS (peer to peer). It needs HTTPS, which GitHub Pages provides.
- Fonts load from Google Fonts, so the first load needs internet.
- `index.html` is about 13.6 MB. This is fine for GitHub (limit is 100 MB per file).
