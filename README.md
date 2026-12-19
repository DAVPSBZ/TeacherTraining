# DAV Training Needs Proforma – Web App

Teacher Training Needs data-entry form + admin dashboard.
**Front-end** → GitHub Pages (`docs/`) · **Back-end + database** → Google Apps Script + Google Sheet (`apps-script/`).

> GitHub Pages only serves static files, so the Google Sheet connection stays in Apps Script.
> The Pages site talks to it through the Apps Script web-app URL (`doPost` JSON API).

## 1. Back-end (Google Sheet + Apps Script)
1. Create a Google Sheet. Either import `sample/Sample_Training_Sheet.xlsx` (File ▸ Import ▸ *Replace spreadsheet*) **or** run `setupSampleSheet()` once.
2. **Extensions ▸ Apps Script** → paste `Code.gs`, `Index.html`, `Admin.html`, `Style.html` (and set `appsscript.json` if you show the manifest).
   *(or use clasp: `npm i -g @google/clasp && clasp login`, copy `.clasp.json.example` → `.clasp.json`, `clasp push`)*
3. **Deploy ▸ New deployment ▸ Web app** → Execute as **Me**, Access **Anyone** → copy the URL ending in `/exec`.
   The same URL already works as a stand-alone form (`…/exec`) and admin (`…/exec?page=admin`).
4. After every code change: **Manage deployments ▸ Edit ▸ New version**.

## 2. Front-end on GitHub Pages
1. Open `docs/config.js` and paste the `/exec` URL into `API_URL`.
2. Push to GitHub:
   ```bash
   git init && git add . && git commit -m "Training needs app"
   git branch -M main
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
3. GitHub repo ▸ **Settings ▸ Pages ▸ Source = GitHub Actions**. Each push to `main` rebuilds and publishes.
4. Site: `https://<user>.github.io/<repo>/` · Admin: `https://<user>.github.io/<repo>/admin.html`

## Editing
Edit only files in `apps-script/` (+ `docs/config.js`). `python3 build.py` regenerates `docs/index.html` and `docs/admin.html` (the Action does it automatically).

## Settings tab keys
`FormTitle, FormSubtitle, LogoUrl, AdminPassword, DeadlineText, DeadlineAt, MinWords, NoPeriodClasses, NoChapterClasses, Footer`

**Security:** change `AdminPassword` in the Settings sheet; keep that sheet private.
