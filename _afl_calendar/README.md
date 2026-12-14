# AFL calendar hosting and updates

The app lives at **https://tonycorke.github.io/afl-calendar/**.

The repository's other pages are preserved. The workflow builds the whole site
using GitHub's Jekyll Pages action, as the existing branch publisher did.

## One-time Pages setup

In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**.
Then open **Actions → Publish site and update AFL calendar → Run workflow**.
Select the `main` branch. The run must finish successfully before the app is live.

## Data update workflow

- Runs at 20:23 UTC daily: 07:23 AEDT or 06:23 AEST in Sydney. GitHub may delay it.
- Also runs on pushes to `main`, using the existing dataset for normal code pushes.
- Manual runs refresh upstream data by default. Clear the refresh checkbox to
  redeploy the existing snapshot while troubleshooting an upstream outage.
- Restores and saves `_afl_calendar/.cache` using GitHub Actions cache.
- Checks ETag/Last-Modified using HEAD, falling back to conditional GET.
- Discovers available AFL Tables seasons, including new seasons as they appear.
- Rejects stale upstream responses or reduced historical coverage. A failed run
  leaves the previously deployed website live.
- Tests filter behaviour, scores, leap days, season discovery and caching.
- Commits changed game data back to `main` using GitHub's temporary workflow token.
  There are no personal access tokens or extra secrets to set up. Unchanged data
  is not committed just to update a timestamp.
- Deploys the entire site. The newly checked timestamp is included in the deployed
  manifest even when game data is unchanged.

The build job needs `contents: write` to save changed data. Deployment uses
`pages: write` and `id-token: write`. A protected main branch may require a
different approval/PR flow; the workflow never force-pushes. If another commit
arrives while refreshed data is being saved, the push may fail safely: rerun it.

GitHub can evict caches; the next run then downloads the source data again.
Scheduled workflows in public repositories can be disabled after 60 days without
repository activity. Check the Actions page if updates stop and re-enable the
workflow if needed. The app displays the source-check timestamp in its data panel.

Local checks from the repository root:

```sh
python -m pip install -r _afl_calendar/requirements.txt
python _afl_calendar/test_updater.py
node _afl_calendar/test_core.cjs
python _afl_calendar/update_data.py --strict
```

## Embed in Squarespace

1. Edit the page where you want the calendar.
2. Add a **Code** block and set its mode to **HTML**.
3. Paste the contents of `squarespace-embed.html` from this directory.
4. Keep **Display Source** off, save the page, and open the published page.
5. Give the block full available width. Increase the iframe height if desired.

The app scrolls within its frame; the full-tab link offers more room on phones.
JavaScript/iframe Code Blocks require a qualifying Squarespace plan. The embed
may not render fully while logged into the Squarespace editor; verify the public
page in a separate tab. Your readers do not need GitHub accounts.

## References

- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows
- https://support.squarespace.com/hc/en-us/articles/206543167-Add-custom-code-to-a-page-with-code-blocks
