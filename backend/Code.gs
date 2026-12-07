/**
 * Happy Box Co. — Address Book backend (Google Apps Script)
 *
 * The Google Sheet this script is attached to IS the cloud database.
 *   Sheet "Customers": one row per customer (you can view it, but please edit
 *                      through the app so nothing gets out of step).
 *   Sheet "Log":       every import / Maps change / hide / unhide, with time.
 *
 * Setup (once, about 5 minutes) — see SETUP.md for screenshots-free steps:
 *   1. Project Settings (gear) → Script properties → Add property
 *        APP_PIN = the passcode staff will type in the app (6+ digits recommended)
 *   2. Run the function `setup` once (authorise when Google asks).
 *   3. Deploy → New deployment → Web app → Execute as: Me,
 *      Who has access: Anyone → Deploy → copy the Web app URL into the app.
 *
 * Customers are matched by Name (Busy/Tally account names are unique), so a
 * re-uploaded Excel updates mobile / address / tel. of existing customers and
 * adds new ones. The Google Maps link and Hidden flag are kept as they are.
 * Customers missing from a newer Excel are NOT deleted; they are marked
 * "In latest Excel = No" so you can decide whether to hide them.
 */

var SHEET = 'Customers';
var LOG_SHEET = 'Log';
var HEADERS = ['Key', 'Name', 'Mobile', 'Address 1', 'Address 2', 'Address 3', 'Address 4',
               'Tel', 'Google Maps', 'Hidden', 'In latest Excel', 'Updated'];
var COL = { key: 0, name: 1, mobile: 2, a1: 3, a2: 4, a3: 5, a4: 6, tel: 7, maps: 8,
            hidden: 9, inLatest: 10, updated: 11 };
var EXCEL_FIELDS = ['name', 'mobile', 'a1', 'a2', 'a3', 'a4', 'tel'];
var MAX_FAILS = 10;          // wrong PINs allowed per 15 minutes
var MAX_ROWS = 5000;

// ---------- entry points ----------

function doGet() {
  return json_({ ok: true, app: 'HBC Address Book', note: 'Use the app page to access data.' });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkPin_(req.pin);
    switch (req.action) {
      case 'ping':      return json_({ ok: true });
      case 'list':      return json_(list_());
      case 'import':    return json_(withLock_(function () { return import_(req.rows, req.fileName); }));
      case 'setMaps':   return json_(withLock_(function () { return setMaps_(req.key, req.maps); }));
      case 'setHidden': return json_(withLock_(function () { return setHidden_(req.key, req.hidden); }));
      default:          return json_({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/** Run once from the editor to create the sheets. Safe to run again. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).setNumberFormat('@'); // keep mobiles as text
  sh.setFrozenRows(1);
  sh.hideColumns(1); // Key is internal
  var log = ss.getSheetByName(LOG_SHEET) || ss.insertSheet(LOG_SHEET);
  if (log.getLastRow() === 0) log.appendRow(['Time', 'Action', 'Details']);
  log.setFrozenRows(1);
  var pin = PropertiesService.getScriptProperties().getProperty('APP_PIN');
  Logger.log(pin ? 'Setup done. APP_PIN is set.' :
    'Setup done, but APP_PIN is NOT set yet: Project Settings → Script properties → add APP_PIN.');
}

// ---------- actions ----------

function list_() {
  var rows = readRows_();
  var customers = rows.map(function (r) {
    return {
      key: r[COL.key], name: r[COL.name], mobile: r[COL.mobile],
      a1: r[COL.a1], a2: r[COL.a2], a3: r[COL.a3], a4: r[COL.a4], tel: r[COL.tel],
      maps: r[COL.maps], hidden: r[COL.hidden] === 'Yes',
      missing: r[COL.inLatest] === 'No', updated: r[COL.updated]
    };
  });
  return { ok: true, customers: customers,
           lastImport: PropertiesService.getScriptProperties().getProperty('LAST_IMPORT') || '' };
}

function import_(incoming, fileName) {
  if (!Array.isArray(incoming) || incoming.length === 0) throw new Error('No customers found in the file');
  if (incoming.length > MAX_ROWS) throw new Error('Too many rows (' + incoming.length + ')');
  var rows = readRows_();
  var byKey = {};
  rows.forEach(function (r, i) { byKey[r[COL.key]] = i; });
  var now = stamp_();
  var seen = {};
  var added = 0, updated = 0, unchanged = 0, skipped = 0;

  incoming.forEach(function (c) {
    var rec = {};
    EXCEL_FIELDS.forEach(function (f) { rec[f] = clean_(c && c[f], 300); });
    var key = keyOf_(rec.name);
    if (!key || seen[key]) { skipped++; return; }
    seen[key] = true;
    if (byKey.hasOwnProperty(key)) {
      var r = rows[byKey[key]];
      var changed = EXCEL_FIELDS.some(function (f) { return r[COL[f]] !== rec[f]; });
      EXCEL_FIELDS.forEach(function (f) { r[COL[f]] = rec[f]; });
      r[COL.inLatest] = 'Yes';
      if (changed) { r[COL.updated] = now; updated++; } else { unchanged++; }
    } else {
      var n = HEADERS.map(function () { return ''; });
      n[COL.key] = key;
      EXCEL_FIELDS.forEach(function (f) { n[COL[f]] = rec[f]; });
      n[COL.hidden] = 'No'; n[COL.inLatest] = 'Yes'; n[COL.updated] = now;
      byKey[key] = rows.length;
      rows.push(n);
      added++;
    }
  });

  var notInFile = 0;
  rows.forEach(function (r) {
    if (!seen[r[COL.key]]) { r[COL.inLatest] = 'No'; notInFile++; }
  });

  rows.sort(function (a, b) { return a[COL.key] < b[COL.key] ? -1 : a[COL.key] > b[COL.key] ? 1 : 0; });
  writeRows_(rows);
  var summary = added + ' new, ' + updated + ' updated, ' + unchanged + ' unchanged, ' +
                notInFile + ' not in file' + (skipped ? ', ' + skipped + ' skipped' : '');
  PropertiesService.getScriptProperties().setProperty('LAST_IMPORT', now + ' · ' + clean_(fileName, 100));
  log_('Import', clean_(fileName, 100) + ': ' + summary);
  return { ok: true, added: added, updated: updated, unchanged: unchanged,
           notInFile: notInFile, skipped: skipped };
}

function setMaps_(key, maps) {
  maps = clean_(maps, 500);
  if (maps && !isMapsUrl_(maps)) throw new Error('That does not look like a Google Maps link');
  return updateOne_(key, function (r) { r[COL.maps] = maps; },
                    function (r) { return (maps ? 'Maps set: ' : 'Maps cleared: ') + r[COL.name]; });
}

function setHidden_(key, hidden) {
  return updateOne_(key, function (r) { r[COL.hidden] = hidden ? 'Yes' : 'No'; },
                    function (r) { return (hidden ? 'Hidden: ' : 'Unhidden: ') + r[COL.name]; });
}

function updateOne_(key, mutate, describe) {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) throw new Error('Customer not found');
  var keys = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i][0]) === String(key)) {
      var range = sh.getRange(i + 2, 1, 1, HEADERS.length);
      var r = range.getValues()[0].map(String);
      mutate(r);
      r[COL.updated] = stamp_();
      range.setValues([r]);
      log_('Edit', describe(r));
      return { ok: true };
    }
  }
  throw new Error('Customer not found (re-open the app to refresh)');
}

// ---------- helpers ----------

function checkPin_(pin) {
  var expected = PropertiesService.getScriptProperties().getProperty('APP_PIN');
  if (!expected) throw new Error('Server not set up: APP_PIN missing');
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('pinFails') || 0);
  if (fails >= MAX_FAILS) throw new Error('Too many wrong passcodes. Try again in 15 minutes.');
  if (String(pin || '') !== expected) {
    cache.put('pinFails', String(fails + 1), 900);
    throw new Error('WRONG_PIN');
  }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('Busy, please try again');
  try { return fn(); } finally { lock.releaseLock(); }
}

function sheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET);
  if (!sh) { setup(); sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET); }
  return sh;
}

function readRows_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, HEADERS.length).getValues()
    .map(function (r) { return r.map(function (v) { return v == null ? '' : String(v); }); })
    .filter(function (r) { return r[COL.key]; });
}

function writeRows_(rows) {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, HEADERS.length).clearContent();
  if (rows.length) {
    var range = sh.getRange(2, 1, rows.length, HEADERS.length);
    range.setNumberFormat('@');
    range.setValues(rows);
  }
}

function log_(action, details) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var log = ss.getSheetByName(LOG_SHEET) || ss.insertSheet(LOG_SHEET);
  log.appendRow([stamp_(), action, details]);
}

function keyOf_(name) { return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase(); }

function clean_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

function isMapsUrl_(u) {
  return /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+\/maps)(\/|\?|$)/i.test(u);
}

function stamp_() {
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MM-yyyy HH:mm');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
