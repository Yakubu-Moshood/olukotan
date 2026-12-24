# Olukotan Web Companion

The web companion is an installable progressive web app for phones, tablets, Chromebooks, macOS, Linux and Windows. It keeps an offline browser copy in IndexedDB and can explicitly synchronise Olukotan-created files with Google Drive.

## Privacy model

- A project is saved locally before any network sync is attempted.
- Drive access is optional and initiated with the **Connect Drive** button.
- The app requests full Drive access (`drive`), so the phone can see the project folders the PC saves through Google Drive for desktop. It only opens and changes Olukotan project folders.
- OAuth access tokens remain in memory and expire; they are not stored in project files.
- Nothing is overwritten when a project changed in two places: both versions are kept (see Sync).
- Fountain remains downloadable as an ordinary UTF-8 file.

## Build

```powershell
npm.cmd install
npm.cmd run build
npm.cmd run test:pwa
```

Deploy the contents of `dist` to the root of any static HTTPS host. The build uses relative asset paths and can also be served from a subdirectory.

## Sync

The rules are in `src/lib/sync-decision.ts` (a pure function with a test for every row) and carried out by `src/lib/drive-sync.ts`. Each device remembers a fingerprint of the script and planning it last synced. Dates and clocks never decide which version wins.

| This device since the last sync | Drive since the last sync | What happens |
|---|---|---|
| Same | Same | Nothing |
| Changed | Same | Sent to Drive |
| Same | Changed | Brought from Drive |
| Changed | Changed to the same thing | Remembered as synced |
| Changed | Changed differently | Both kept: Drive's version, and this device's as "Title (this device, date)" |
| Never synced | Not there | Sent to Drive |
| Synced before | Not there any more | The writer is asked; saying no keeps it on this device only |
| Not here | There | Brought from Drive |
| Anything | Half-finished, damaged, or there twice | Nothing changes, and the home screen says why |

- Planning goes up first, then the script, then `olukotan-project.json`, which carries a `contentFingerprint` of the other two. A mismatch means a save is still arriving. The PC drops that note when it saves.
- While a project is open, saves are sent in the background and the open project is never replaced. If Drive changed meanwhile, saving carries on locally until the writer taps **Sync now** on the home screen.
- A project is open for writing in one tab at a time.
- **Known limit:** if two devices write to Drive within the same second or so, the later write can win. Google Drive keeps the earlier version of the file in its own version history for a limited time.

## Configure Google Drive

1. In Google Cloud Console, create or select a project.
2. Enable the Google Drive API.
3. Configure the OAuth consent screen.
4. Create an OAuth 2.0 Client ID of type **Web application**.
5. Add the deployed site's exact HTTPS origin under **Authorised JavaScript origins**. For local testing, add `http://localhost:4173`.
6. In Olukotan Web, open **Settings**, paste the client ID, enable explicit Drive sync, save, and select **Connect Drive**.

No client secret belongs in the browser application. Google documents this browser token model at <https://developers.google.com/identity/oauth2/web/guides/use-token-model> and Drive scopes at <https://developers.google.com/workspace/drive/api/guides/api-specific-auth>.

## Updates

Every release gets its own offline cache, named after its contents, and pages are fetched from the network first. An installed copy therefore shows a new release the next time it opens, and still opens offline. Settings → Updates shows which build a copy is and can check for a newer one (`version.json`). The deploy workflow runs all tests before anything goes live.

## Hosting requirement

Phone/tablet access from anywhere requires a stable public HTTPS address. Static hosting does not need a database or application server. Google Drive provides the optional cross-device file transport after the OAuth origin is registered.

## Current limitations

- Hosting and Google Cloud OAuth configuration require the owner's account and cannot be completed anonymously.
- Drive access must be renewed after the short-lived browser token expires.
- The PWA synchronises the manifest, the screenplay and all planning (`screenplay-data.json`); attachments and supporting documents follow in a later milestone.
- Browsers may clear offline storage. Olukotan asks them not to, but Drive sync or regular backups (**Back up** on the home screen) are recommended. **Restore a backup** brings a ZIP back as a new project.
