/**
 * Clockify → Google Sheets: import your own Clockify time entries into a sheet called "Hours".
 *
 * Setup (once):
 *   1. In your spreadsheet: Extensions → Apps Script, paste this file, save.
 *   2. Project Settings → Script properties → add CLOCKIFY_KEY = your Clockify API key
 *      (Clockify → avatar → Preferences → Advanced → Manage API keys → Generate).
 *   3. Run importHours once and approve the permissions.
 *   4. Optional: run installDailyTrigger to refresh the sheet every morning.
 *
 * Limits of this script: your own entries only (not the whole team), the last DAYS days,
 * up to MAX_PAGES × PAGE_SIZE entries. See README.md.
 *
 * MIT License. Written and maintained by the maker of HourSync (https://hoursync.quolby.com).
 */

const DAYS = 30;                      // how far back to import
const PAGE_SIZE = 200;
const MAX_PAGES = 25;                 // a cap, so a bug can never loop through your hourly quota
const SHEET_NAME = 'Hours';

// The global host. If your workspace is pinned to a data region, use its host instead,
// e.g. 'https://euc1.clockify.me/api/v1' (EU), 'https://use2.clockify.me/api/v1' (USA),
// 'https://euw2.clockify.me/api/v1' (UK) or 'https://apse2.clockify.me/api/v1' (AU).
const API = 'https://api.clockify.me/api/v1';

function clockify_(url) {
  const key = PropertiesService.getScriptProperties().getProperty('CLOCKIFY_KEY');
  if (!key) throw new Error('Add CLOCKIFY_KEY in Project Settings > Script properties.');
  const res = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: { 'X-Api-Key': key.trim() },   // Clockify uses X-Api-Key, not "Authorization: Bearer"
    muteHttpExceptions: true                // so the body of a 4xx can be read
  });
  const code = res.getResponseCode();
  if (code === 401) throw new Error('Clockify did not accept the API key (401). Generate a new one and paste it again.');
  if (code === 429) throw new Error('Rate limited by Clockify. A Free workspace gets a limited number of requests per hour.');
  if (code < 200 || code >= 300) throw new Error('Clockify ' + code + ': ' + res.getContentText().slice(0, 300));
  return { data: JSON.parse(res.getContentText()), headers: res.getAllHeaders() };
}

function whoAmI() {
  const me = clockify_(API + '/user').data;
  Logger.log('userId: %s   activeWorkspace: %s', me.id, me.activeWorkspace);
  return me;
}

// Time entries carry a projectId only. Resolve names with one paged call.
function projectNames_(workspaceId) {
  const map = {};
  for (let page = 1; page <= 20; page++) {
    const batch = clockify_(API + '/workspaces/' + workspaceId + '/projects' +
      '?page=' + page + '&page-size=' + PAGE_SIZE).data;
    batch.forEach(function (p) { map[p.id] = p.name; });
    if (batch.length < PAGE_SIZE) break;
  }
  return map;
}

// The default page size is 50: leave it out and you silently import 50 entries.
// Stop on the Last-Page header OR on a short page, and never beyond MAX_PAGES.
function fetchEntries_(workspaceId, userId, startIso, endIso) {
  const rows = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = clockify_(API + '/workspaces/' + workspaceId + '/user/' + userId + '/time-entries' +
      '?start=' + encodeURIComponent(startIso) + '&end=' + encodeURIComponent(endIso) +
      '&page=' + page + '&page-size=' + PAGE_SIZE);
    const batch = res.data;
    rows.push.apply(rows, batch);
    const last = String(res.headers['Last-Page'] || res.headers['last-page'] || '').toLowerCase();
    if (last === 'true' || batch.length < PAGE_SIZE) break;
  }
  return rows;
}

// A description that starts with = + - or @ would be read as a formula by Sheets.
function text_(s) {
  s = String(s == null ? '' : s);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function importHours() {
  const ss = SpreadsheetApp.getActive();           // run it from a script bound to the sheet
  const tz = ss.getSpreadsheetTimeZone();          // the sheet's zone: Clockify times are UTC
  const me = whoAmI();

  const end = new Date();
  const start = new Date(end.getTime() - DAYS * 24 * 3600 * 1000);
  const iso = function (d) { return Utilities.formatDate(d, 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'"); };

  const names = projectNames_(me.activeWorkspace);
  const entries = fetchEntries_(me.activeWorkspace, me.id, iso(start), iso(end));

  // Hours come from end − start. The "duration" field has shipped in more than one format.
  const rows = entries.map(function (e) {
    const s = new Date(e.timeInterval.start);
    const f = e.timeInterval.end ? new Date(e.timeInterval.end) : null;
    const hours = f ? (f.getTime() - s.getTime()) / 3600000 : 0;
    return [
      Utilities.formatDate(s, tz, 'yyyy-MM-dd'),
      text_(e.description || '(no description)'),
      text_(names[e.projectId] || '(no project)'),
      Utilities.formatDate(s, tz, 'HH:mm'),
      f ? Utilities.formatDate(f, tz, 'HH:mm') : '(running)',
      Math.round(hours * 100) / 100
    ];
  });

  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  sheet.clear();
  sheet.getRange(1, 1, 1, 6).setValues([['Date', 'Description', 'Project', 'Start', 'End', 'Hours']]);
  if (rows.length) sheet.getRange(2, 1, rows.length, 6).setValues(rows);
  Logger.log('Imported %s entries into "%s".', rows.length, SHEET_NAME);
}

// Refresh every morning around 06:30 in the spreadsheet's time zone.
function installDailyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'importHours'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('importHours')
    .timeBased().atHour(6).nearMinute(30).everyDays(1)
    .inTimezone(SpreadsheetApp.getActive().getSpreadsheetTimeZone())
    .create();
}
