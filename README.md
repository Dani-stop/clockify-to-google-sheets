# Clockify to Google Sheets (Apps Script)

A single, free Google Apps Script file that imports your Clockify time entries into a Google Sheet, with project names, start and end times and hours, and can refresh it every morning.

It uses the official Clockify API v1. Nothing to host and no third-party server: the script runs in your own Google account.

## What you get

A sheet called `Hours`:

| Date | Description | Project | Start | End | Hours |
|------|-------------|---------|-------|-----|-------|
| 2026-12-01 | Homepage copy | Acme website | 09:00 | 11:30 | 2.5 |

## Setup (5 minutes)

1. Open your spreadsheet → **Extensions → Apps Script**.
2. Paste [`Code.gs`](Code.gs) and save.
3. **Project Settings → Script properties → Add**: `CLOCKIFY_KEY` = your Clockify API key.
   In Clockify: avatar → **Preferences → Advanced → Manage API keys → Generate**. Clockify shows the key once.
4. Select `importHours` and click **Run**. Approve the permissions the first time.
5. Optional: run `installDailyTrigger` once to refresh the sheet every morning at about 06:30.

## Things this script handles

- **Auth:** Clockify uses the `X-Api-Key` header, not `Authorization: Bearer`.
- **Pagination:** the default page size is 50. The script asks for 200 per page and stops on the `Last-Page` header or on a short page, with a hard cap.
- **Hours:** computed from `end − start`. The `duration` field has shipped in more than one format.
- **Time zones:** Clockify returns UTC. Dates and times are written in the spreadsheet's own time zone, so an entry at 00:30 does not land on the previous day.
- **Project names:** entries only carry a `projectId`; names are resolved with one paged call.
- **Formula injection:** a description starting with `=` is written as text.
- **Data regions:** if your workspace is pinned to the EU, US, UK or AU region, change `API` at the top of the file.

## Limits

- **Your own entries only.** This script reads `/user/{userId}/time-entries`. Importing every person in a workspace needs the Reports API, and on Clockify's Free plan a report covers at most 31 days per request.
- **The last 30 days** by default (change `DAYS`).
- **No client or task columns.** Add them if you need them.
- **You maintain it.** If Clockify changes a response, the script is yours to fix.

## If you would rather not maintain a script

[HourSync](https://hoursync.quolby.com/?utm_source=github&utm_medium=referral&utm_campaign=clockify-apps-script) is a Google Sheets add-on built from the same code, by the same person. It adds:

- the **whole workspace** in one import, with a Person column (for Clockify admins);
- **Free-plan workspaces**: long ranges are split into windows that Clockify accepts;
- totals per project and per person, a daily refresh, and a panel instead of code.

Importing your own hours by hand stays free. The daily refresh and ranges longer than 31 days are Pro (€19/month). The whole-workspace import is Team (€49/month flat, not per person). A 14-day trial of everything starts with your first import. This script stays free and MIT-licensed either way.

A longer write-up of every API detail above: [Pull Clockify time entries into Google Sheets with the API](https://hoursync.quolby.com/clockify-api-time-entries-google-sheets?utm_source=github&utm_medium=referral&utm_campaign=clockify-apps-script).

## License

MIT. See [LICENSE](LICENSE).

Clockify is a trademark of CAKE.com. Google Sheets is a trademark of Google LLC. This project is not affiliated with either.
