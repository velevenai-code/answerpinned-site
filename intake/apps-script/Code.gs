/**
 * AnswerPinned client intake: Google Apps Script web app.
 * Runs as hello@answerpinned.com (the account that deploys it). Free, no servers, no keys.
 *
 * What it does
 *  - action "create": saves one client record (Google Sheet row + record.json) in Drive, after checking the
 *    client accepted the agreement, and returns a client id (used as Stripe client_reference_id) and an upload token.
 *  - action "file":   saves one logo/photo into that client's Drive folder.
 *  - action "finish": records how many files arrived, so nothing is silently dropped.
 *  - GET:             health check only. It never returns client data.
 *
 * Everything lands in the Drive folder "AnswerPinned Clients" (owned by the deploying account):
 *   AnswerPinned Client Records (Sheet)   one row per client, newest at the bottom
 *   <client id> - <business name>/        record.json, agreement-acceptance.txt, files/ (logo + photos)
 */

var ROOT_NAME = 'AnswerPinned Clients';
var SHEET_NAME = 'AnswerPinned Client Records';
var AGREEMENT_VERSION = 'v1';
var MAX_FILE_BYTES = 12 * 1024 * 1024;   // per file, after base64 decode
var MAX_FILES_PER_CLIENT = 25;           // logo + 20 photos, with headroom
var MAX_CREATES_PER_HOUR = 40;           // crude abuse brake
var CATEGORIES = ['logo', 'exterior', 'interior', 'team', 'products', 'jobs'];
var HEADERS = ['Client ID', 'Created (Pacific)', 'Plan', 'Contact name', 'Email', 'Contact phone', 'Business name', 'Category',
  'Business phone', 'Website', 'Street address (PRIVATE)', 'City', 'State', 'ZIP', 'Service area cities', 'Hours', 'Services',
  'Logo files', 'Photo files', 'Photos expected', 'Files failed', 'Agreement version', 'Agreement accepted at (UTC)',
  'Paid? (fill in from Stripe)', 'Drive folder', 'Notes',
  'Renewal consent', 'Renewal consent at (client, UTC)', 'Renewal consent at (server, UTC)', 'Renewal consent version', 'Renewal consent text SHA-256'];

function doGet() { return out_({ ok: true, service: 'answerpinned-intake', agreement_version: AGREEMENT_VERSION }); }

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'create') return out_(create_(body));
    if (body.action === 'file') return out_(file_(body));
    if (body.action === 'finish') return out_(finish_(body));
    return out_({ ok: false, error: 'unknown action', fatal: true });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function props_() { return PropertiesService.getScriptProperties(); }
function str_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max || 500); }
function clean_(s) { return str_(s, 80).replace(/[\\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'client'; }

function rootFolder_() {
  var p = props_(), id = p.getProperty('ROOT_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var it = DriveApp.getFoldersByName(ROOT_NAME);
  var f = it.hasNext() ? it.next() : DriveApp.createFolder(ROOT_NAME);
  p.setProperty('ROOT_ID', f.getId());
  return f;
}

function sheet_() {
  var p = props_(), id = p.getProperty('SHEET_ID'), ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) {} }
  if (!ss) {
    ss = SpreadsheetApp.create(SHEET_NAME);
    var file = DriveApp.getFileById(ss.getId());
    rootFolder_().addFile(file); DriveApp.getRootFolder().removeFile(file);
    p.setProperty('SHEET_ID', ss.getId());
    var sh = ss.getSheets()[0]; sh.setName('Clients');
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  var sheet = ss.getSheetByName('Clients') || ss.getSheets()[0];
  // Older sheets were created with fewer columns: add any missing header cells (new columns are always appended at the end).
  var have = sheet.getLastColumn();
  if (have < HEADERS.length) sheet.getRange(1, have + 1, 1, HEADERS.length - have).setValues([HEADERS.slice(have)]).setFontWeight('bold');
  return sheet;
}

function newId_() {
  var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
  for (var i = 0; i < 6; i++) s += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  return 'AP-' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyMMdd') + '-' + s;
}

function brake_() {
  var cache = CacheService.getScriptCache(), k = 'creates_' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHH');
  var n = Number(cache.get(k) || 0) + 1;
  cache.put(k, String(n), 3600);
  if (n > MAX_CREATES_PER_HOUR) throw new Error('Too many sign-ups right now. Please try again in a few minutes.');
}

function hoursText_(hours) {
  return (hours || []).map(function (h) { return str_(h.day, 12).slice(0, 3) + ' ' + (h.closed ? 'Closed' : str_(h.open, 8) + '-' + str_(h.close, 8)); }).join('; ');
}

function create_(b) {
  var r = b.record || {}, a = b.agreement || {}, rc = b.renew_consent || null;
  if (b.hp) return { ok: true, id: 'AP-OK', token: 'x' };                         // honeypot: pretend success
  if (a.accepted !== true || a.version !== AGREEMENT_VERSION) return { ok: false, fatal: true, error: 'Agreement not accepted.' };
  if (!str_(r.email) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(str_(r.email))) return { ok: false, fatal: true, error: 'A valid email is required.' };
  if (!str_(r.business_name)) return { ok: false, fatal: true, error: 'Business name is required.' };
  if (['fix', 'shop', 'growing', 'website', 'bundle', 'bundlecare'].indexOf(r.plan) < 0) return { ok: false, fatal: true, error: 'Unknown plan.' };
  // The optional-upkeep plan renews monthly: require the recorded consent (ticked box, ISO time, wording version and hash).
  if (r.plan === 'bundlecare' && !(rc && rc.consented === true && str_(rc.consented_at, 40) && str_(rc.text_version, 60) && str_(rc.text_hash, 80))) return { ok: false, fatal: true, error: 'Renewal consent not recorded.' };
  brake_();

  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var id = newId_(), token = Utilities.getUuid().replace(/-/g, '');
    var addr = r.address || {};
    var now = new Date();
    var folder = rootFolder_().createFolder(id + ' - ' + clean_(r.business_name));
    folder.createFolder('files');
    var planName = str_(r.plan_name, 120);
    if (r.plan === 'website' && str_(r.website_build, 80)) planName = (planName + ' — ' + str_(r.website_build, 80)).slice(0, 160);
    var record = {
      client_id: id, created_at: now.toISOString(), plan: r.plan, plan_name: planName,
      website_build: (r.plan === 'website' || r.plan === 'bundle') ? str_(r.website_build, 80) : '',
      contact: { name: str_(r.contact_name, 120), email: str_(r.email, 200), phone: str_(r.contact_phone, 40) },
      business: {
        name: str_(r.business_name, 200), category: str_(r.category, 120), phone: str_(r.business_phone, 40), website: str_(r.website, 300),
        address: { street: str_(addr.street, 200), city: str_(addr.city, 100), state: str_(addr.state, 40), zip: str_(addr.zip, 20), hidden_from_customers: true },
        service_area_cities: (r.service_area_cities || []).slice(0, 60).map(function (c) { return str_(c, 80); }),
        hours: (r.hours || []).slice(0, 7).map(function (h) { return { day: str_(h.day, 12), closed: !!h.closed, open: str_(h.open, 8), close: str_(h.close, 8) }; }),
        services: str_(r.services, 3000)
      },
      files_expected: { logo: Number(r.logo_expected) ? 1 : 0, photos: Math.min(Number(r.photos_expected) || 0, 20) },
      agreement: { accepted: true, version: str_(a.version, 10), accepted_at_client: str_(a.accepted_at, 40), accepted_at_server: now.toISOString(),
        url: str_(a.agreement_url, 200), text: str_(a.text, 1000), page: str_(a.page, 200), user_agent: str_(b.ua, 300) },
      renew_consent: rc && rc.consented === true ? { consented: true, consented_at_client: str_(rc.consented_at, 40), recorded_at_server: now.toISOString(), plan: str_(rc.plan, 20),
        text_version: str_(rc.text_version, 60), text_sha256: str_(rc.text_hash, 80), text: str_(rc.text, 1200) } : null,
      stripe: { client_reference_id: id, note: r.plan === 'website' ? 'No Stripe payment. The website price is confirmed on intake.' : 'Match the Stripe payment by client_reference_id = client_id.' }
    };
    folder.createFile('record.json', JSON.stringify(record, null, 2), 'application/json');
    folder.createFile('agreement-acceptance.txt', 'Client ' + id + ' (' + record.contact.email + ') accepted the AnswerPinned Client Service Agreement ' + record.agreement.version +
      '\nAccepted at (client clock): ' + record.agreement.accepted_at_client + '\nAccepted at (server clock): ' + record.agreement.accepted_at_server +
      '\nAgreement page: ' + record.agreement.url + '\n\nText agreed to:\n' + record.agreement.text + '\n' +
      (record.renew_consent ? '\nMonthly renewal consent (ticked box), client clock ' + record.renew_consent.consented_at_client + ', server clock ' + record.renew_consent.recorded_at_server +
        '\nWording version: ' + record.renew_consent.text_version + '  SHA-256: ' + record.renew_consent.text_sha256 + '\nText consented to:\n' + record.renew_consent.text + '\n' : ''), 'text/plain');

    var row = [id, Utilities.formatDate(now, 'America/Los_Angeles', 'yyyy-MM-dd HH:mm'), record.plan_name, record.contact.name, record.contact.email, record.contact.phone,
      record.business.name, record.business.category, record.business.phone, record.business.website,
      record.business.address.street, record.business.address.city, record.business.address.state, record.business.address.zip,
      record.business.service_area_cities.join(', '), hoursText_(record.business.hours), record.business.services,
      0, 0, record.files_expected.photos, '', record.agreement.version, record.agreement.accepted_at_server, '', folder.getUrl(), '',
      record.renew_consent ? 'Yes' : '', record.renew_consent ? record.renew_consent.consented_at_client : '', record.renew_consent ? record.renew_consent.recorded_at_server : '',
      record.renew_consent ? record.renew_consent.text_version : '', record.renew_consent ? record.renew_consent.text_sha256 : ''];
    sheet_().appendRow(row);

    props_().setProperty('f_' + id, folder.getId() + '|' + token);
    try {
      MailApp.sendEmail({
        to: Session.getEffectiveUser().getEmail(),
        subject: 'New AnswerPinned signup ' + id + ': ' + record.business.name + ' (' + record.plan_name + ')',
        body: (r.plan === 'website'
          ? 'New website request. No Stripe payment; confirm the price on intake. Reference ' + id + '.\n\n'
          : 'New client signup (not yet confirmed paid; match Stripe by client_reference_id ' + id + ').\n\n') +
          'Business: ' + record.business.name + ' (' + record.business.category + ')\nContact: ' + record.contact.name + ', ' + record.contact.email + ', ' + record.contact.phone +
          '\nPlan: ' + record.plan_name + '\nService area: ' + record.business.service_area_cities.join(', ') +
          '\nAgreement ' + record.agreement.version + ' accepted at ' + record.agreement.accepted_at_server +
          '\nPhotos expected: ' + record.files_expected.photos + (record.files_expected.logo ? ' + logo' : '') +
          '\n\nFolder (record, agreement proof, files): ' + folder.getUrl() + '\nFull row is in the sheet "' + SHEET_NAME + '". The street address is stored privately and is not in this email.'
      });
    } catch (mailErr) { /* notification is best effort; the record is already saved */ }
    return { ok: true, id: id, token: token };
  } finally { lock.releaseLock(); }
}

function folderFor_(id, token) {
  var v = props_().getProperty('f_' + str_(id, 40));
  if (!v) throw new Error('Unknown client reference.');
  var parts = v.split('|');
  if (!token || parts[1] !== token) throw new Error('Bad upload token.');
  return DriveApp.getFolderById(parts[0]);
}

function file_(b) {
  var folder = folderFor_(b.id, b.token);
  var cat = str_(b.category, 20);
  if (CATEGORIES.indexOf(cat) < 0) return { ok: false, fatal: true, error: 'Unknown file category.' };
  var mime = str_(b.mime, 30);
  if (mime !== 'image/jpeg' && mime !== 'image/png') return { ok: false, fatal: true, error: 'Only JPG or PNG.' };
  var bytes = Utilities.base64Decode(String(b.data || ''));
  if (!bytes.length || bytes.length > MAX_FILE_BYTES) return { ok: false, fatal: true, error: 'Bad file size.' };
  var sig = (bytes[0] & 255) + ',' + (bytes[1] & 255);
  if (sig !== '255,216' && sig !== '137,80') return { ok: false, fatal: true, error: 'File is not a JPG or PNG.' };

  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var files = folder.getFoldersByName('files').next();
    var count = 0, it = files.getFiles(); while (it.hasNext()) { it.next(); count++; }
    if (count >= MAX_FILES_PER_CLIENT) return { ok: false, fatal: true, error: 'File limit reached.' };
    var ext = mime === 'image/png' ? 'png' : 'jpg';
    var base = clean_(String(b.filename || 'file').replace(/\.[^.]+$/, '')).slice(0, 50);
    var name = cat + '-' + ('0' + (count + 1)).slice(-2) + '-' + base + '.' + ext;
    var f = files.createFile(Utilities.newBlob(bytes, mime, name));
    return { ok: true, name: f.getName() };
  } finally { lock.releaseLock(); }
}

function finish_(b) {
  var folder = folderFor_(b.id, b.token);
  var files = folder.getFoldersByName('files').next(), logos = 0, photos = 0, it = files.getFiles();
  while (it.hasNext()) { var n = it.next().getName(); if (n.indexOf('logo-') === 0) logos++; else photos++; }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_(), cell = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(str_(b.id, 40)).matchEntireCell(true).findNext();
    if (cell) {
      var row = cell.getRow(), failed = (b.files_failed || []).slice(0, 30).map(function (s) { return str_(s, 80); }).join(', ');
      sh.getRange(row, 18, 1, 2).setValues([[logos, photos]]);
      sh.getRange(row, 21).setValue(failed);
    }
  } finally { lock.releaseLock(); }
  return { ok: true, logos: logos, photos: photos };
}

/** Optional: run once from the editor to create the folder + sheet and trigger the permission prompts. */
function setup() { rootFolder_(); sheet_(); MailApp.getRemainingDailyQuota(); Logger.log('Ready. Folder: ' + rootFolder_().getUrl()); }
