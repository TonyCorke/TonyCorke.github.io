AFL calendar

Open https://tonycorke.github.io/afl-calendar/

The interactive calendar includes men's and women's competition selection,
all requested match filters, zoom/pan, highlighted dates, a paginated match
list and cumulative quarter-score details. Definitions appear inside the app.

The repository's "Publish site and update AFL calendar" workflow checks for
new source data daily at 20:23 UTC (07:23 AEDT / 06:23 AEST in Sydney).
You can also run it from Actions > Publish site and update AFL calendar >
Run workflow. Leave "Check AFL sources for new results" enabled to refresh.

The Python updater, tests and setup guide are in /_afl_calendar in the repository.
The updater checks ETag / Last-Modified headers before downloading changed data.
The browser checks manifest.json and caches the normalized dataset in IndexedDB.

Sources: AFL Tables (men) and the official AFL API (women), following the
source selection and calendar layout in the supplied fitzRoy R script.
