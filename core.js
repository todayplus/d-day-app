/* 디데이 달력 — 날짜 계산 공통 모듈 (페이지와 서비스워커가 함께 씀)
   음력 변환은 lunar.js(korean-lunar-calendar, 한국천문연구원 기준 데이터, 음력 1000~2050년)에 맡긴다. */
(function (g) {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const isYmd = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
  const toUTC = s => { const p = parse(s); return Date.UTC(p.y, p.m - 1, p.d); };
  const fromUTC = t => { const d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  const addDays = (s, n) => fromUTC(toUTC(s) + n * 864e5);
  const between = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5); // b - a (일)
  const today = () => ymd(new Date());
  const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const num = v => v.toLocaleString('ko-KR');
  const WD = '일월화수목금토';
  const fmt = s => { const p = parse(s); return `${p.y}.${pad(p.m)}.${pad(p.d)} (${WD[new Date(p.y, p.m - 1, p.d).getDay()]})`; };
  const fmtShort = s => { const p = parse(s); return `${p.y}.${pad(p.m)}.${pad(p.d)}`; };

  /* ---------- 음력 ---------- */
  let LC = null;
  const lc = () => (LC = LC || (g.KoreanLunarCalendar ? new g.KoreanLunarCalendar() : null));
  // strict: 그 날짜가 실제로 있어야만 변환. 아니면 윤달 없는 해는 평달로, 30일 없는 달은 29일로 맞춘다.
  function lunarToSolar(y, m, d, leap, strict) {
    const c = lc(); if (!c) return null;
    const tries = strict ? [[d, !!leap]] : [[d, !!leap], [29, !!leap], [d, false], [29, false]];
    for (const [dd, lp] of tries) {
      if (dd > d) continue;
      if (c.setLunarDate(y, m, dd, lp)) { const s = c.getSolarCalendar(); return s.year + '-' + pad(s.month) + '-' + pad(s.day); }
    }
    return null;
  }
  function solarToLunar(s) {
    const c = lc(); if (!c || !isYmd(s)) return null;
    const p = parse(s);
    if (!c.setSolarDate(p.y, p.m, p.d)) return null;
    const l = c.getLunarCalendar();
    return { y: l.year, m: l.month, d: l.day, leap: !!l.intercalation };
  }
  const lunarText = l => l ? `음력 ${l.leap ? '윤' : ''}${l.m}.${l.d}` : '';

  /* ---------- 반복·대상 날짜 ---------- */
  const baseYear = it => (it.cal === 'lunar' && it.lunar ? it.lunar.y : parse(it.date).y);
  function occIn(it, Y) { // Y년(음력 항목은 음력 Y년)의 그날
    if (it.cal === 'lunar' && it.lunar) return lunarToSolar(Y, it.lunar.m, it.lunar.d, it.lunar.leap);
    const p = parse(it.date); const d = (p.m === 2 && p.d === 29 && !isLeap(Y)) ? 28 : p.d;
    return Y + '-' + pad(p.m) + '-' + pad(d);
  }
  // 매년 반복이면 오늘 이후 가장 가까운 그날, 아니면 원래 날짜. prev = 직전 회차, n = 몇 주년
  function target(it, t = today()) {
    if (it.repeat !== 'yearly' || it.mode === 'count') return { date: it.date, prev: null, n: 0 };
    const by = baseYear(it), ty = parse(t).y;
    let prev = null;
    for (let Y = Math.max(by, ty - 2); Y <= ty + 2; Y++) {
      const s = occIn(it, Y); if (!s) continue;
      if (s >= t) return { date: s, prev, n: Y - by };
      prev = s;
    }
    return { date: prev || it.date, prev: null, n: 0 };
  }
  function view(it, t = today()) {
    const tg = target(it, t), k = between(t, tg.date);
    let big, cls;
    if (k > 0) { big = 'D-' + num(k); cls = 'fut'; }
    else if (it.mode === 'count') { big = num(1 - k) + '일째'; cls = k === 0 ? 'today' : 'cnt'; }
    else if (k === 0) { big = 'D-Day'; cls = 'today'; }
    else { big = 'D+' + num(-k); cls = 'past'; }
    return { big, cls, k, date: tg.date, prev: tg.prev, n: tg.n };
  }

  /* ---------- 기념일(100일 단위·주년) ---------- */
  function milestones(it, t = today()) {
    const out = [], s = it.date;
    out.push({ label: '50일', date: addDays(s, 49) });
    for (let n = 100; n <= 10000; n += 100) out.push({ label: num(n) + '일', date: addDays(s, n - 1) });
    const by = baseYear(it);
    for (let n = 1; n <= 60; n++) { const d = occIn(it, by + n); if (d) out.push({ label: n + '주년', date: d, year: true }); }
    out.sort((a, b) => a.date.localeCompare(b.date) || (a.year ? -1 : 1));
    return out.map(m => ({ ...m, k: between(t, m.date) }));
  }
  const nextMilestone = (it, t = today()) => milestones(it, t).find(m => m.k >= 0) || null;
  function upcomingYears(it, count = 5, t = today()) { // 매년 반복 항목의 다음 회차들
    const tg = target(it, t), by = baseYear(it), out = [];
    for (let n = tg.n; out.length < count && n < tg.n + count + 3; n++) {
      const d = occIn(it, by + n); if (d && d >= t) out.push({ label: n > 0 ? n + '주년' : '처음', date: d, k: between(t, d) });
    }
    return out;
  }

  /* ---------- 진행률 ---------- */
  function progress(it, t = today()) {
    let from, to, label;
    if (it.mode === 'count') {
      if (t < it.date) return null;
      const all = milestones(it, t), nx = all.find(m => m.k >= 0); if (!nx) return null;
      const past = all.filter(m => m.k < 0);
      from = past.length ? past[past.length - 1].date : it.date; to = nx.date; label = nx.label + '까지';
    } else {
      const tg = target(it, t); to = tg.date; from = tg.prev || (isYmd(it.start) ? it.start : null);
      label = tg.prev ? '지난 회차부터' : '시작일부터';
    }
    if (!from || from >= to) return null;
    const total = between(from, to), done = between(from, t);
    return { from, to, label, pct: Math.max(0, Math.min(100, done / total * 100)) };
  }

  /* ---------- 알림 ---------- */
  function event(it, t) {
    if (it.mode === 'count') { const m = nextMilestone(it, t); return m ? { date: m.date, name: `${it.title} ${m.label}` } : null; }
    return { date: target(it, t).date, name: it.title };
  }
  function due(items, t = today(), hour = 9, now = new Date()) {
    if (now.getHours() < hour) return [];
    const out = [];
    for (const it of items || []) {
      if (it.archived || !Array.isArray(it.remind) || !it.remind.length) continue;
      const ev = event(it, t); if (!ev) continue;
      const k = between(t, ev.date);
      if (it.remind.includes(k)) out.push({
        key: it.id + '|' + ev.date + '|' + k, id: it.id,
        title: k === 0 ? `오늘은 ${ev.name}` : `D-${k} · ${ev.name}`,
        body: k === 0 ? `${fmt(ev.date)}, 바로 오늘이에요.` : `${fmt(ev.date)}까지 ${k}일 남았어요.`
      });
    }
    return out;
  }

  /* ---------- IndexedDB (서비스워커가 읽을 수 있게 상태를 복사해 둔다) ---------- */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('dday', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function kvGet(k) { const db = await idb(); return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
  async function kvSet(k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }
  async function notifyDue(show) {
    const st = await kvGet('state'); if (!st || !st.notify) return 0;
    const list = due(st.items, today(), st.hour ?? 9);
    const sent = (await kvGet('sent')) || []; let n = 0;
    for (const d of list) { if (sent.includes(d.key)) continue; sent.push(d.key); await kvSet('sent', sent.slice(-300)); await show(d); n++; }
    return n;
  }

  g.DD = { pad, ymd, isYmd, parse, addDays, between, today, num, fmt, fmtShort, lunarToSolar, solarToLunar, lunarText,
    occIn, target, view, milestones, nextMilestone, upcomingYears, progress, due, kvGet, kvSet, notifyDue };
})(typeof self !== 'undefined' ? self : globalThis);
