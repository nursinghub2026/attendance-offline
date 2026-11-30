/* مساعد إذن الموقع
   بيكشف حالة إذن الموقع وبيظهر بطاقة إرشاد للطالب:
   - prompt: زرار واحد يطلب الإذن من المتصفح
   - granted: تأكيد أخضر صغير
   - denied: خطوات قصيرة حسب الجهاز (آيفون/أندرويد) مع مبدّل بينهم + زرار إعادة محاولة */
(function () {
  'use strict';

  // مايظهرش في لوحة الأدمن
  if (new URLSearchParams(location.search).get('admin') === '1') return;

  function isIOS() {
    var ua = navigator.userAgent;
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isAndroid() { return /Android/i.test(navigator.userAgent); }
  function isChromeIOS() { return /CriOS/i.test(navigator.userAgent); }

  var PIN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:22px;height:22px;flex:none"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
  var OK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px;flex:none"><path d="m5 13 4 4L19 7"/></svg>';
  var LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:22px;height:22px;flex:none"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  var STEPS = {
    ios: [
      'دوس على أيقونة <b dir="ltr">aA</b> (أو أيقونة الصفحة) في شريط العنوان فوق.',
      'اختار <b>إعدادات الموقع الإلكتروني</b> (Website Settings).',
      'خلي <b>الموقع</b> (Location) = <b>سماح</b> (Allow).',
      'ارجع للصفحة دي ودوس <b>إعادة المحاولة</b> تحت.'
    ],
    android: [
      'دوس على أيقونة <b>القفل</b> (أو ⋮) جنب رابط الصفحة فوق.',
      'اختار <b>الأذونات</b> (Permissions).',
      'فعّل <b>الموقع</b> (Location).',
      'اتأكد إن <b>الـGPS</b> شغال في إعدادات الموبايل نفسه (قائمة الإعدادات السريعة).',
      'ارجع للصفحة دي ودوس <b>إعادة المحاولة</b> تحت.'
    ]
  };
  var IOS_CHROME_NOTE = 'لو بتستخدم <b>Chrome على الآيفون</b>: إعدادات الموبايل ← Chrome ← الموقع ← «أثناء الاستخدام» (While Using the App)، وبعدين ارجع ودوس إعادة المحاولة.';
  var EXTRA_LINE = 'لو لسه مش شغال بعد الخطوات: اعمل <b>تحديث للصفحة</b> (اسحب لفوق)، ولو المشكلة مستمرة كلم المسؤول.';

  var el = null, permStatus = null, currentState = null, busy = false;
  var forcedPlatform = null, deniedTab = null;

  function detectedPlatform() {
    if (forcedPlatform) return forcedPlatform;
    if (isIOS()) return 'ios';
    return 'android';
  }

  function shell(inner, tone) {
    var border = tone === 'green' ? 'border-emerald-300 bg-emerald-50' : tone === 'red' ? 'border-rose-300 bg-rose-50' : 'border-gold-400 bg-gold-200/30';
    return '<div class="rounded-2xl border ' + border + ' p-4 space-y-3" dir="rtl">' + inner + '</div>';
  }

  function titleRow(icon, text, color) {
    return '<div class="flex items-center gap-2 ' + color + '">' + icon + '<h3 class="font-extrabold text-base">' + text + '</h3></div>';
  }

  function goldBtn(id, label) {
    return '<button type="button" id="' + id + '" class="w-full py-3.5 rounded-2xl bg-gradient-to-l from-ink-950 to-ink-700 text-gold-200 font-extrabold text-base shadow-lg ring-1 ring-gold-500/40 active:scale-[.98] transition">' + label + '</button>';
  }

  function renderPrompt() {
    return shell(
      titleRow(PIN_SVG, 'تفعيل الموقع مطلوب للتسجيل', 'text-ink-900') +
      '<p class="text-sm leading-7 text-slate-600">التسجيل بيتم بتحديد مكانك جوه الكلية. دوس الزرار ده، ولما المتصفح يسألك اختار <b>سماح / Allow</b>.</p>' +
      goldBtn('lh-allow', 'السماح بتحديد الموقع') +
      '<p class="text-[11px] text-slate-400 leading-5">مش بنسجّل مكانك غير لحظة التسجيل بس، والموقع بيتحدد على موبايلك.</p>',
      'gold'
    );
  }

  function renderGranted() {
    return '<div class="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 flex items-center gap-2 text-emerald-800" dir="rtl">' +
      OK_SVG + '<p class="text-sm font-extrabold flex-1">الموقع مسموح — جاهز للتسجيل</p>' +
      '<button type="button" id="lh-hide" class="text-emerald-600 text-lg leading-none px-1" aria-label="إخفاء">×</button></div>';
  }

  function tabBtn(platform, label, active) {
    return '<button type="button" data-lh-tab="' + platform + '" class="flex-1 py-2 rounded-xl text-sm font-extrabold transition ' +
      (active ? 'bg-ink-900 text-gold-300 shadow' : 'bg-white/70 text-slate-500 border border-slate-200') + '">' + label + '</button>';
  }

  function renderDenied() {
    var tab = deniedTab || detectedPlatform();
    deniedTab = tab;
    var steps = STEPS[tab];
    var list = steps.map(function (s, i) {
      return '<li class="flex gap-2.5 items-start"><span class="flex-none w-6 h-6 rounded-full bg-ink-900 text-gold-300 text-[12px] font-extrabold flex items-center justify-center mt-0.5">' + (i + 1) + '</span><span class="text-sm leading-7 text-slate-700">' + s + '</span></li>';
    }).join('');
    var chromeNote = tab === 'ios' ? '<p class="text-xs leading-6 text-slate-500 bg-white/60 border border-slate-200 rounded-xl px-3 py-2">' + IOS_CHROME_NOTE + '</p>' : '';
    return shell(
      titleRow(LOCK_SVG, 'إذن الموقع مقفول من المتصفح', 'text-rose-700') +
      '<p class="text-sm leading-7 text-slate-600">المتصفح حافظ رفض الموقع للصفحة دي، فمش هينفع نحدد مكانك غير لما تسمح بيه يدوي من الإعدادات. اختار جهازك:</p>' +
      '<div class="flex gap-2">' + tabBtn('ios', 'آيفون', tab === 'ios') + tabBtn('android', 'أندرويد', tab === 'android') + '</div>' +
      '<ol class="space-y-2">' + list + '</ol>' +
      chromeNote +
      '<p id="lh-still" class="hidden text-xs font-extrabold text-rose-600">لسه مقفول — راجع الخطوات فوق وتأكد إنك حفظت التغيير.</p>' +
      goldBtn('lh-retry', 'إعادة المحاولة') +
      '<p class="text-[11px] text-slate-400 leading-5">' + EXTRA_LINE + '</p>',
      'red'
    );
  }

  function render(state) {
    currentState = state;
    if (!el) return;
    if (state === 'granted') el.innerHTML = renderGranted();
    else if (state === 'denied') el.innerHTML = renderDenied();
    else el.innerHTML = renderPrompt();
    wire();
  }

  function wire() {
    var allow = document.getElementById('lh-allow');
    if (allow) allow.addEventListener('click', requestOnce);
    var retry = document.getElementById('lh-retry');
    if (retry) retry.addEventListener('click', retryCheck);
    var hide = document.getElementById('lh-hide');
    if (hide) hide.addEventListener('click', function () { el.classList.add('hidden'); });
    document.querySelectorAll('[data-lh-tab]').forEach(function (b) {
      b.addEventListener('click', function () { deniedTab = b.getAttribute('data-lh-tab'); render('denied'); });
    });
  }

  function requestOnce() {
    if (busy || !navigator.geolocation) return;
    busy = true;
    var b = document.getElementById('lh-allow');
    if (b) { b.disabled = true; b.textContent = 'جاري طلب الإذن...'; }
    navigator.geolocation.getCurrentPosition(
      function () { busy = false; render('granted'); },
      function (e) {
        busy = false;
        if (e && e.code === 1) render('denied');
        else render('prompt');
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  }

  function retryCheck() {
    var still = document.getElementById('lh-still');
    queryPerm(function (st) {
      if (st === 'granted') { render('granted'); return; }
      if (st === 'prompt') { render('prompt'); requestOnce(); return; }
      // لسه denied
      if (still) still.classList.remove('hidden');
      // جرب نطلب فعليًا — بعض المتصفحات بتحدّث الحالة متأخر
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          function () { render('granted'); },
          function () {},
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 }
        );
      }
    });
  }

  function queryPerm(cb) {
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then(function (ps) {
        permStatus = ps;
        ps.onchange = function () { render(ps.state === 'granted' ? 'granted' : ps.state === 'denied' ? 'denied' : 'prompt'); };
        cb(ps.state);
      }).catch(function () { cb('prompt'); });
    } else cb('prompt');
  }

  function mount() {
    var form = document.getElementById('attendance-form');
    if (!form || document.getElementById('loc-helper')) return;
    el = document.createElement('div');
    el.id = 'loc-helper';
    form.prepend(el);
    queryPerm(function (st) { render(st === 'granted' ? 'granted' : st === 'denied' ? 'denied' : 'prompt'); });
  }

  // واجهة للمعاينة والاختبار
  window.__locHelper = {
    setState: function (state, platform) { forcedPlatform = platform || null; deniedTab = null; mount(); render(state); },
    state: function () { return currentState; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  // لو الكارت اتبني بعدين (SPA)، راقب ظهور الفورم
  var mo = new MutationObserver(function () { if (!document.getElementById('loc-helper')) mount(); });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
