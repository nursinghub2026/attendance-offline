// ===== حضور أوفلاين - نسخة واجهة فرقة 1 + تشيك الموقع (Google Apps Script) =====
// شيت مستقل خاص بالأوفلاين. مفيش أي اتصال بباك اند فرقة 1.
var COLLEGE = { lat: 31.2672275, lng: 32.2972865 };
var DEF_RADIUS = 260, DEF_MAXACC = 100;
var SHEETS = {
  att_Sessions: ['id', 'courseName', 'sessionDate', 'rawOpen', 'createdAtMs', 'closeAtMs', 'doctor'],
  att_Records: ['id', 'sessionId', 'studentName', 'timestamp', 'deviceId', 'lat', 'lng', 'acc', 'dist', 'status', 'fixed'],
  att_Roster: ['name'],
  att_Courses: ['name', 'doctors']
};
const BASIC_DRS = ['محمد عمر', 'حياة محمد', 'منى عبد الرحمن', 'السيدة جمال'];
        const DEFAULT_COURSES = [
          { name: 'أساسيات نظري', doctors: BASIC_DRS },
            { name: 'أساسيات عملي', doctors: BASIC_DRS },
              { name: 'تشريح', doctors: ['إيمان السعيد'] },
                { name: 'علم وظائف الأعضاء', doctors: ['منى عبدالباري'] },
                  { name: 'لغة إنجليزية 1', doctors: ['دينا حسن'] },
                    { name: 'علم الجودة', doctors: ['أميرة مصطفى'] },
                      { name: 'طرق تنمية ذاتية', doctors: ['زينب عيد'] },
                        { name: 'أخلاقيات المهنة والتشريعات', doctors: ['ناهد حافظ'] },
                          { name: 'مهارات التواصل', doctors: ['سمر عطية'] }
                          ];

                          const nn = s => String(s || '').trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
                          const clean = s => String(s || '').trim().replace(/\s+/g, ' ');


                          
function P_() { return PropertiesService.getScriptProperties(); }
function cfg_() {
  var p = P_();
  return { lat: +(p.getProperty('LAT') || COLLEGE.lat), lng: +(p.getProperty('LNG') || COLLEGE.lng),
    radius: +(p.getProperty('RADIUS') || DEF_RADIUS), maxAcc: +(p.getProperty('MAXACC') || DEF_MAXACC) };
}
// ===== سياج الكلية متعدد الأضلاع (اختياري) =====
// POLY في Script Properties: [[lat,lng],[lat,lng],...] بترتيب الحدود (مش متقاطع).
// لو POLY فاضي أو مش موجود، النظام بيرجع تلقائيًا للدايرة القديمة (RADIUS/LAT/LNG).
function poly_() {
  var raw = P_().getProperty('POLY');
  if (!raw) return null;
  try {
    var a = JSON.parse(raw);
    if (!a || !a.length || a.length < 3) return null;
    var out = [];
    for (var i = 0; i < a.length; i++) {
      var la = +a[i][0], ln = +a[i][1];
      if (!isFinite(la) || !isFinite(ln) || Math.abs(la) > 90 || Math.abs(ln) > 180) return null;
      out.push([la, ln]);
    }
    return out;
  } catch (e) { return null; }
}
// النقطة جوه المضلع؟ (ray casting)
function inPoly_(lat, lng, poly) {
  var c = false;
  for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    var yi = poly[i][0], xi = poly[i][1], yj = poly[j][0], xj = poly[j][1];
    if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
// مسافة بالمتر من نقطة لضلع واحد
function segDist_(lat, lng, a, b) {
  var ky = 110574, kx = 111320 * Math.cos(rad_(lat));
  var ax = (a[1] - lng) * kx, ay = (a[0] - lat) * ky;
  var bx = (b[1] - lng) * kx, by = (b[0] - lat) * ky;
  var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  var t = L > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
  var px = ax + t * dx, py = ay + t * dy;
  return Math.sqrt(px * px + py * py);
}
// أقرب مسافة بالمتر من النقطة لحدود المضلع
function edgeDist_(lat, lng, poly) {
  var best = Infinity;
  for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    var d = segDist_(lat, lng, poly[j], poly[i]);
    if (d < best) best = d;
  }
  return best;
}

function adminPass_() { return P_().getProperty('ADMIN_PASS') || 'admin123'; }
function isAdmin_(b) { var p = adminPass_(); return !!p && String(b.adminKey || '') === p; }
function rad_(d) { return d * Math.PI / 180; }
function dist_(a, b, c, d) {
  var R = 6371000, dl = rad_(c - a), dg = rad_(d - b);
  var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(rad_(a)) * Math.cos(rad_(c)) * Math.sin(dg / 2) * Math.sin(dg / 2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function db() {
  var id = P_().getProperty('SS_ID');
  if (id) return SpreadsheetApp.openById(id);
  var s = SpreadsheetApp.create('حضور أوفلاين - كلية التمريض');
  P_().setProperty('SS_ID', s.getId());
  return s;
}
var _sh = {};
function sheet(name) {
  if (_sh[name]) return _sh[name];
  var ss = db(), w = SHEETS[name].length, sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), w).setNumberFormat('@');
    sh.getRange(1, 1, 1, w).setValues([SHEETS[name]]);
  }
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  return (_sh[name] = sh);
}
function read(name) {
  var sh = sheet(name), n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, SHEETS[name].length).getValues();
}
function sess(r) {
  var raw = String(r[3]).toLowerCase() === 'true', closeAt = Number(r[5]) || 0;
  return { id: r[0], courseName: r[1], sessionDate: r[2], rawOpen: raw, createdAtMs: Number(r[4]) || 0, closeAtMs: closeAt,
    doctor: String(r[6] || ''), isOpen: raw && (!closeAt || Date.now() < closeAt) };
}
function findS(id) { return read('att_Sessions').filter(function (x) { return String(x[0]) === String(id); })[0]; }
function rosterNames() { return read('att_Roster').map(function (r) { return String(r[0]); }).filter(Boolean); }
function recOut(r) {
  return { id: r[0], sessionId: r[1], studentName: r[2], timestamp: r[3], lat: r[5], lng: r[6], acc: +r[7] || 0,
    dist: r[8] === '' ? null : +r[8], status: String(r[9] || 'in'), fixed: String(r[10]) === '1' };
}
// المسجلين "من الكلية" بس بيتقفل اسمهم. اللي "برا" يقدر يعيد من نفس الجهاز ويتصحح لنفس السجل.
function takenIdx(sid, names) {
  var got = {};
  read('att_Records').forEach(function (r) { if (String(r[1]) === String(sid) && String(r[9] || 'in') === 'in') got[nn(r[2])] = 1; });
  var t = []; names.forEach(function (n, i) { if (got[nn(n)]) t.push(i); }); return t;
}

var A = {
  init: function (b) {
    var r = findS(b.sid); if (!r) throw new Error('not_found');
    var names = rosterNames();
    return { session: sess(r), names: names, taken: takenIdx(b.sid, names), cfg: cfg_() };
  },
  session: function (b) { var r = findS(b.sid); if (!r) throw new Error('not_found'); return { session: sess(r) }; },
  roster: function (b) { var names = rosterNames(); return { names: names, taken: takenIdx(b.sid, names) }; },
  courses: function () {
    var rows = read('att_Courses').filter(function (r) { return String(r[0]).trim(); });
    return { courses: rows.length ? rows.map(function (r) { return { name: String(r[0]), doctors: String(r[1] || '').split('|').map(function (s) { return s.trim(); }).filter(Boolean) }; }) : DEFAULT_COURSES };
  },
  config: function () { return { cfg: cfg_(), poly: poly_(), now: Date.now() }; },
  // فحص للقراءة بس (من غير أي كتابة): بيرجع الحالة والمسافة لنقطة. للاختبار.
  geoCheck: function (b) {
    var c = cfg_(), lat = +b.lat, lng = +b.lng, acc = +b.acc;
    if (!isFinite(lat) || !isFinite(lng)) throw new Error('no_location');
    if (!isFinite(acc) || acc <= 0) acc = c.maxAcc;
    if (acc > c.maxAcc) throw new Error('low_accuracy');
    var poly = poly_(), slack = Math.min(acc, c.maxAcc), d, status;
    if (poly) { d = edgeDist_(lat, lng, poly); status = (inPoly_(lat, lng, poly) || d <= slack) ? 'in' : 'out'; }
    else { d = dist_(c.lat, c.lng, lat, lng); status = (d - slack) <= c.radius ? 'in' : 'out'; }
    return { status: status, dist: Math.round(d), acc: Math.round(acc), mode: poly ? 'polygon' : 'circle' };
  },

  addRecord: function (b) {
    var c = cfg_(), s = findS(b.sessionId);
    if (!s) throw new Error('not_found');
    if (!sess(s).isOpen) throw new Error('closed');
    var names = rosterNames(), key = nn(b.studentName);
    if (!key || nn(names[b.rosterIdx]) !== key) throw new Error('invalid_name');
    var lat = +b.lat, lng = +b.lng, acc = +b.acc;
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) throw new Error('no_location');
    if (!isFinite(acc) || acc <= 0) acc = c.maxAcc;
    if (acc > c.maxAcc) { var e = new Error('low_accuracy'); throw e; }
    var dev = String(b.deviceId || '').slice(0, 60);
    var recs = read('att_Records'), sh = sheet('att_Records'), mine = -1, other = false;
    recs.forEach(function (r, i) {
      if (String(r[1]) !== String(b.sessionId)) return;
      if (nn(r[2]) === key) mine = i;
      else if (dev && String(r[4]) === dev) other = true;
    });
    if (other) throw new Error('device_used');
    var poly = poly_(), d, status, slack = Math.min(acc, c.maxAcc);
    // بنخصم دقة الـGPS من المسافة: فائدة الشك للطالب. مفيش حد يتحسب "برا" ظلم.
    if (poly) {
      var inside = inPoly_(lat, lng, poly);
      d = edgeDist_(lat, lng, poly);
      status = (inside || d <= slack) ? 'in' : 'out';
    } else {
      d = dist_(c.lat, c.lng, lat, lng);
      status = (d - slack) <= c.radius ? 'in' : 'out';
    }
    if (mine >= 0) {
      var m = recs[mine];
      if (String(m[9] || 'in') === 'in' || String(m[10]) === '1') {
        if (String(m[9] || 'in') === 'in') throw new Error('duplicate');
        return { status: 'out', dist: Math.round(+m[8] || 0), acc: Math.round(+m[7] || 0), fixed: true };
      }
      if (dev && m[4] && String(m[4]) !== dev) throw new Error('duplicate');
      sh.getRange(mine + 2, 4, 1, 7).setValues([[new Date().toISOString(), dev, String(lat), String(lng), String(acc), String(Math.round(d)), status]]);
      return { status: status, dist: Math.round(d), acc: Math.round(acc), retry: true };
    }
    sh.appendRow([Utilities.getUuid(), b.sessionId, names[b.rosterIdx], new Date().toISOString(), dev, String(lat), String(lng), String(acc), String(Math.round(d)), status, '']);
    return { status: status, dist: Math.round(d), acc: Math.round(acc) };
  },

  // ---- أدمن ----
  adminCheck: function () { return {}; },
  adminAddRecord: function (b) {
    var name = clean(b.studentName); if (!name) throw new Error('invalid_name');
    if (!findS(b.sessionId)) throw new Error('not_found');
    var recs = read('att_Records'), sh = sheet('att_Records'), k = nn(name);
    for (var i = 0; i < recs.length; i++) if (String(recs[i][1]) === String(b.sessionId) && nn(recs[i][2]) === k) {
      if (String(recs[i][9] || 'in') === 'in') throw new Error('duplicate');
      sh.getRange(i + 2, 4, 1, 1).setValue(new Date().toISOString()); sh.getRange(i + 2, 10, 1, 2).setValues([['in', '1']]); return {};
    }
    sh.appendRow([Utilities.getUuid(), b.sessionId, name, new Date().toISOString(), 'admin', '', '', '', '', 'in', '1']);
    return {};
  },
  // تصحيح الأدمن: بيغلب التشيك الأوتوماتيك
  setStatus: function (b) {
    var st = String(b.status || ''); if (st !== 'in' && st !== 'out') throw new Error('missing');
    var recs = read('att_Records'), sh = sheet('att_Records');
    for (var i = 0; i < recs.length; i++) if (recs[i][0] === b.id) { sh.getRange(i + 2, 10, 1, 2).setValues([[st, '1']]); return {}; }
    throw new Error('not_found');
  },
  deleteRecord: function (b) {
    var recs = read('att_Records'), i = recs.findIndex(function (r) { return r[0] === b.id; });
    if (i >= 0) sheet('att_Records').deleteRow(i + 2);
    return {};
  },
  adminList: function (b) {
    var recs = read('att_Records'), counts = {};
    recs.forEach(function (r) { if (String(r[9] || 'in') === 'in') counts[r[1]] = (counts[r[1]] || 0) + 1; });
    return { sessions: read('att_Sessions').map(sess), counts: counts, cfg: cfg_(),
      records: recs.filter(function (r) { return r[1] === b.sid; }).map(recOut) };
  },
  saveSession: function (b) {
    var sh = sheet('att_Sessions'), rows = read('att_Sessions');
    var i = rows.findIndex(function (r) { return String(r[0]) === String(b.id); });
    var mins = Number(b.closeAfterMin) || 0;
    var closeAt = b.isOpen && mins > 0 ? Date.now() + mins * 60000 : 0;
    if (b.keepClose && b.isOpen && i >= 0) closeAt = Number(rows[i][5]) || 0;
    var row = [b.id, String(b.courseName || '').slice(0, 80), b.sessionDate || '', String(!!b.isOpen), Number(b.createdAtMs) || Date.now(), closeAt, String(b.doctor || '').slice(0, 60)];
    if (i >= 0) sh.getRange(i + 2, 1, 1, 7).setValues([row]); else sh.appendRow(row);
    return {};
  },
  deleteSession: function (b) {
    var i = read('att_Sessions').findIndex(function (r) { return String(r[0]) === String(b.id); });
    if (i >= 0) sheet('att_Sessions').deleteRow(i + 2);
    var rs = sheet('att_Records'), all = read('att_Records');
    var keep = all.filter(function (r) { return String(r[1]) !== String(b.id); });
    if (keep.length !== all.length) {
      if (keep.length) rs.getRange(2, 1, keep.length, SHEETS.att_Records.length).setValues(keep);
      rs.getRange(keep.length + 2, 1, all.length - keep.length, SHEETS.att_Records.length).clearContent();
    }
    return {};
  },
  setCourses: function (b) {
    var list = (b.courses || []).map(function (c) { return { name: clean(c.name).replace(/\|/g, ' '), doctors: (c.doctors || []).map(function (d) { return clean(d).replace(/\|/g, ' '); }).filter(Boolean) }; }).filter(function (c) { return c.name; });
    if (!list.length) throw new Error('empty');
    var sh = sheet('att_Courses'), old = sh.getLastRow(), rows = list.map(function (c) { return [c.name, c.doctors.join('|')]; });
    if (sh.getMaxRows() < rows.length + 1) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
    sh.getRange(2, 1, rows.length, 2).setValues(rows);
    if (old - 1 > rows.length) sh.getRange(rows.length + 2, 1, old - 1 - rows.length, 2).clearContent();
    return {};
  },
  setRoster: function (b) {
    var names = (b.names || []).map(clean).filter(Boolean);
    if (!names.length) throw new Error('empty');
    var rs = sheet('att_Roster');
    rs.getRange(2, 1, Math.max(rs.getMaxRows() - 1, 1), 1).clearContent();
    if (rs.getMaxRows() < names.length + 1) rs.insertRowsAfter(rs.getMaxRows(), names.length + 1 - rs.getMaxRows());
    rs.getRange(2, 1, names.length, 1).setValues(names.map(function (n) { return [n]; }));
    var map = {}, any = false;
    (b.renames || []).forEach(function (p) { map[nn(p[0])] = clean(p[1]); any = true; });
    if (any) {
      var recs = read('att_Records'), changed = false;
      var col = recs.map(function (r) { var k = nn(r[2]); if (map[k]) { changed = true; return [map[k]]; } return [r[2]]; });
      if (changed) sheet('att_Records').getRange(2, 3, recs.length, 1).setValues(col);
    }
    return {};
  },
  setRadius: function (b) {
    var r = Math.max(50, Math.min(1000, +b.radius || DEF_RADIUS)); P_().setProperty('RADIUS', String(r)); return { radius: r };
  }
};
var ADMIN_ONLY = ['adminCheck', 'adminAddRecord', 'setStatus', 'deleteRecord', 'adminList', 'saveSession', 'deleteSession', 'setCourses', 'setRoster', 'setRadius'];
var WRITES = ['addRecord', 'adminAddRecord', 'setStatus', 'deleteRecord', 'saveSession', 'deleteSession', 'setRoster', 'setCourses', 'setRadius'];
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out({ ok: true, service: 'offline-attendance-v2' }); }
function doPost(e) {
  var b;
  try { b = JSON.parse(e.postData.contents); } catch (_) { return out({ ok: false, error: 'bad_request' }); }
  if (ADMIN_ONLY.indexOf(b.action) >= 0 && !isAdmin_(b)) return out({ ok: false, error: 'unauthorized' });
  var lock = LockService.getScriptLock(), locked = false;
  try {
    if (WRITES.indexOf(b.action) >= 0) {
      if (!lock.tryLock(12000)) return out({ ok: false, error: 'busy' });
      locked = true;
    }
    var fn = A[b.action];
    if (!fn) return out({ ok: false, error: 'unknown_action' });
    return out(Object.assign({ ok: true }, fn(b)));
  } catch (err) {
    var extra = {};
    if (err && err.message === 'low_accuracy') extra = { maxAcc: cfg_().maxAcc };
    return out(Object.assign({ ok: false, error: String((err && err.message) || err) }, extra));
  } finally { if (locked) lock.releaseLock(); }
}
function setup() { Object.keys(SHEETS).forEach(sheet); return P_().getProperty('SS_ID'); }

// ===== تشغيل / إيقاف المضلع (شغّلهم من المحرر) =====
// enablePoly: يفعّل المضلع (هامش 25 متر). disablePoly: يرجّع الدايرة القديمة فورًا.
function enablePoly() { P_().setProperty('POLY', '[[31.269014,32.296892],[31.26664,32.298492],[31.267863,32.299631],[31.268724,32.297926]]'); return P_().getProperty('POLY'); }
function disablePoly() { P_().deleteProperty('POLY'); return 'circle'; }
