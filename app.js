/* 디데이 달력 — 화면과 동작 */
{
const D = self.DD;
const KEY = 'dday.v1', KEEP = 30;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const PAL = [
  { id: 'auto', name: '시스템 따라가기', c: ['#fff', '#e5322d', '#0f1115'] },
  { id: 'paper', name: '종이', c: ['#fff', '#e5322d', '#141414'] },
  { id: 'night', name: '밤', c: ['#0f1115', '#ff5a4e', '#eef0f4'] },
  { id: 'mint', name: '민트', c: ['#e6f4ee', '#0f8a5f', '#0d2b22'] },
  { id: 'sakura', name: '벚꽃', c: ['#fdeef3', '#d93d74', '#3a1420'] },
  { id: 'ocean', name: '바다', c: ['#0b2a4a', '#46c2ff', '#eaf3ff'] },
  { id: 'mono', name: '먹', c: ['#efefef', '#111', '#fff'] }
];
const CATS = [
  { id: 'work', name: '업무', c: '#2f6fde' }, { id: 'family', name: '가족', c: '#e2821a' },
  { id: 'travel', name: '여행', c: '#12a07c' }, { id: 'love', name: '연인', c: '#e0467c' },
  { id: 'study', name: '공부', c: '#7a5af8' }, { id: 'health', name: '건강', c: '#0e9bb0' },
  { id: 'etc', name: '기타', c: '#5b6b8c' }
];
const catOf = id => CATS.find(c => c.id === id);
const REM = [[0, '당일'], [1, '1일 전'], [3, '3일 전'], [7, '7일 전'], [30, '30일 전']];
const I = {
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 15V3m0 0L8 7m4-4 4 4M5 12v8h14v-8"/></svg>',
  arch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 5h18v4H3zM5 9v10h14V9M10 13h4"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>'
};

let st = { items: [], trash: [], sort: 'near', palette: 'auto', tab: 'active', cat: 'all', notify: false, hour: 9, sample: false };
let editId = null, viewId = null, lastDay = D.today(), undoFn = null, tTimer = 0, deferred = null, shareBlob = null, shareItem = null, showPast = false;

/* ---------- 저장 ---------- */
function norm(it) {
  const lunar = it.lunar && +it.lunar.m ? { y: +it.lunar.y, m: +it.lunar.m, d: +it.lunar.d, leap: !!it.lunar.leap } : null;
  return {
    id: String(it.id || uid()), title: String(it.title || '').trim().slice(0, 40) || '이름 없음',
    date: D.isYmd(it.date) ? it.date : D.today(), cal: it.cal === 'lunar' && lunar ? 'lunar' : 'solar', lunar,
    mode: it.mode === 'count' ? 'count' : 'dday', repeat: it.repeat === 'yearly' ? 'yearly' : 'none',
    start: D.isYmd(it.start) ? it.start : '', cat: catOf(it.cat) ? it.cat : '', memo: String(it.memo || '').slice(0, 80),
    pinned: !!it.pinned, archived: !!it.archived,
    remind: Array.isArray(it.remind) ? [...new Set(it.remind.map(Number).filter(n => REM.some(r => r[0] === n)))] : [],
    created: +it.created || Date.now(), ...(it.deletedAt ? { deletedAt: +it.deletedAt } : {})
  };
}
async function mirror() { try { await D.kvSet('state', { items: st.items, notify: st.notify, hour: st.hour }); } catch (e) {} }
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} mirror(); }
function load() {
  let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) {}
  if (raw) {
    try { const o = JSON.parse(raw); Object.assign(st, o); st.items = (o.items || []).map(norm); st.trash = (o.trash || []).map(norm); } catch (e) {}
    st.tab = 'active'; st.cat = 'all'; return;
  }
  const t = D.today(), y = D.parse(t).y;
  st.items = [
    norm({ title: '새해 첫날', date: (y + 1) + '-01-01', cat: 'etc', created: Date.now() - 4 }),
    norm({ title: '여름휴가', date: D.addDays(t, 150), start: D.addDays(t, -20), cat: 'travel', memo: '숙소 예약하기', remind: [7, 1], created: Date.now() - 3 }),
    norm({ title: '엄마 생신', cal: 'lunar', lunar: { y: 1960, m: 3, d: 12 }, date: D.lunarToSolar(1960, 3, 12, false) || '1960-04-08', repeat: 'yearly', cat: 'family', remind: [7, 0], created: Date.now() - 2 }),
    norm({ title: '운동 시작한 날', date: D.addDays(t, -45), mode: 'count', cat: 'health', created: Date.now() - 1 })
  ];
  st.sample = true; save();
}
function purge() { const lim = Date.now() - KEEP * 864e5, n = st.trash.length; st.trash = st.trash.filter(x => x.deletedAt > lim); if (n !== st.trash.length) save(); }

/* ---------- 목록 ---------- */
const V = it => D.view(it);
function sorted(list) {
  const a = [...list], s = st.sort;
  return a.sort((x, y) => {
    if (x.pinned !== y.pinned) return x.pinned ? -1 : 1;
    if (s === 'date') return V(x).date.localeCompare(V(y).date);
    if (s === 'name') return x.title.localeCompare(y.title, 'ko');
    if (s === 'new') return y.created - x.created;
    const a1 = V(x).k, b1 = V(y).k;
    if ((a1 >= 0) !== (b1 >= 0)) return a1 >= 0 ? -1 : 1;
    return a1 >= 0 ? a1 - b1 : b1 - a1;
  });
}
const active = () => st.items.filter(i => !i.archived);
function featured() { const a = active(); return a.find(i => i.pinned) || sorted(a).find(i => V(i).k >= 0) || sorted(a)[0]; }
function subline(it, v) {
  const parts = [D.fmt(v.date)];
  if (it.cal === 'lunar') parts.push(D.lunarText(it.repeat === 'yearly' ? it.lunar : D.solarToLunar(v.date) || it.lunar));
  if (it.repeat === 'yearly') parts.push(v.n > 0 ? v.n + '주년' : '매년');
  if (it.mode === 'count') parts.push('기념일');
  return parts.map(esc).join(' · ');
}
function barHTML(it) {
  const p = D.progress(it); if (!p) return '';
  return `<div class="bar" role="progressbar" aria-valuenow="${Math.round(p.pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p.pct.toFixed(1)}%"></i></div><div class="pl"><span>${esc(p.label)} ${D.fmtShort(p.from)}</span><span>${Math.floor(p.pct)}%</span></div>`;
}

function render() {
  const h = $('#hero'), f = featured();
  if (!f) {
    h.className = 'hero empty';
    h.innerHTML = `<div class="rings"><i></i><i></i></div><div><div class="big">D-?</div><h2>첫 D-day를 만들어 보세요</h2><p>기다리는 날, 기념하고 싶은 날 무엇이든요.</p><button class="cta" data-act="new">D-day 추가</button></div>`;
  } else {
    const v = V(f), nx = sorted(active()).filter(i => i !== f && V(i).k >= 0).slice(0, 3);
    const ms = f.mode === 'count' ? D.nextMilestone(f) : null;
    h.className = 'hero';
    h.innerHTML = `<div class="rings"><i></i><i></i></div><div><small>${f.pinned ? '고정한 D-day' : v.k >= 0 ? '가장 가까운 D-day' : '최근 D-day'}</small><div class="big">${esc(v.big)}</div><h2>${esc(f.title)}</h2><p>${subline(f, v)}${ms ? ` · 다음 ${esc(ms.label)} D-${D.num(ms.k)}` : ''}</p>${barHTML(f)}</div>${nx.length ? `<ul class="next"><li class="h">그다음 D-day</li>${nx.map(i => `<li><span>${esc(i.title)}</span><b>${esc(V(i).big)}</b></li>`).join('')}</ul>` : ''}`;
  }
  const inTab = st.items.filter(i => st.tab === 'archive' ? i.archived : !i.archived);
  const used = CATS.filter(c => inTab.some(i => i.cat === c.id));
  if (st.cat !== 'all' && !used.some(c => c.id === st.cat)) st.cat = 'all';
  $('#filters').innerHTML = used.length ? [`<button data-cat="all" aria-pressed="${st.cat === 'all'}">전체</button>`, ...used.map(c => `<button data-cat="${c.id}" aria-pressed="${st.cat === c.id}"><span class="dot" style="--c:${c.c}"></span>${c.name}</button>`)].join('') : '';
  $('#filters').classList.toggle('hide', !used.length);
  const q = $('#q').value.trim().toLowerCase();
  const list = sorted(inTab).filter(i => (st.cat === 'all' || i.cat === st.cat) && (!q || [i.title, i.memo, catOf(i.cat)?.name || ''].join(' ').toLowerCase().includes(q)));
  $('#grid').innerHTML = list.length ? list.map(card).join('') : `<p class="none">${q || st.cat !== 'all' ? '조건에 맞는 D-day가 없어요.' : st.tab === 'archive' ? '보관한 D-day가 없어요. 끝난 D-day를 보관하면 여기에 모여요.' : '아직 D-day가 없어요. ‘추가’를 눌러 시작하세요.'}</p>`;
  $('#nActive').textContent = active().length; $('#nArch').textContent = st.items.length - active().length;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === st.tab));
  $('#tCount').textContent = st.trash.length || '';
  $('#sample').classList.toggle('hide', !st.sample);
  $('#sort').value = st.sort;
}
function card(it) {
  const v = V(it), c = catOf(it.cat), ms = it.mode === 'count' ? D.nextMilestone(it) : null;
  return `<article class="card ${v.cls}" data-id="${esc(it.id)}"${c ? ` style="--cc:${c.c}"` : ''}>
    <div class="top"><i></i><i></i>${c ? `<span class="tag l">${c.name}</span>` : ''}${it.pinned ? '<span class="tag r">고정</span>' : ''}</div>
    <button class="body" data-a="open" aria-label="${esc(it.title)} 자세히"><div class="num">${esc(v.big)}</div><h3>${esc(it.title)}</h3><p class="when">${subline(it, v)}</p>
    ${ms ? `<p class="ms">다음 <b>${esc(ms.label)}</b> · ${ms.k ? 'D-' + D.num(ms.k) : '오늘'}</p>` : ''}${barHTML(it)}${it.memo ? `<p class="memo">${esc(it.memo)}</p>` : ''}</button>
    <div class="acts"><button data-a="edit">${I.edit}수정</button><button data-a="share">${I.share}공유</button><button data-a="arch">${I.arch}${it.archived ? '꺼내기' : '보관'}</button><button data-a="del">${I.del}삭제</button></div></article>`;
}

/* ---------- 테마 ---------- */
const mq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  document.documentElement.dataset.p = st.palette === 'auto' ? (mq.matches ? 'night' : 'paper') : st.palette;
  $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#ffffff';
}
mq.addEventListener?.('change', () => { if (st.palette === 'auto') applyTheme(); });
function drawSwatches() {
  $('#sw').innerHTML = PAL.map(p => `<button data-p="${p.id}" aria-pressed="${st.palette === p.id}"><div class="pv" style="background:${p.c[0]}"><i style="background:${p.c[1]}"></i><i style="background:${p.c[2]};border:1px solid rgba(128,128,128,.3)"></i></div><span>${p.name}</span></button>`).join('');
}
$('#sw').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; st.palette = b.dataset.p; save(); applyTheme(); drawSwatches(); });

/* ---------- 모달 공통 ---------- */
const open = d => { try { if (!d.open) d.showModal(); } catch (e) { d.setAttribute('open', ''); } };
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) e.target.closest('dialog').close(); });
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
function ask(msg, yes = '삭제') {
  return new Promise(r => {
    const d = $('#dAsk'); $('#askMsg').textContent = msg; $('#askYes').textContent = yes;
    const done = v => { d.onclose = null; d.close(); r(v); };
    $('#askYes').onclick = () => done(true); $('#askNo').onclick = () => done(false); d.onclose = () => r(false); open(d);
  });
}
function toast(msg, undo) {
  $('#tMsg').textContent = msg; undoFn = undo || null; $('#tUndo').classList.toggle('hide', !undo);
  $('#toast').classList.add('on'); clearTimeout(tTimer); tTimer = setTimeout(() => $('#toast').classList.remove('on'), 5000);
}
$('#tUndo').addEventListener('click', () => { undoFn && undoFn(); undoFn = null; $('#toast').classList.remove('on'); });

/* ---------- 추가·수정 ---------- */
$('#lM').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}월</option>`).join('');
$('#lD').innerHTML = Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">${i + 1}일</option>`).join('');
$('#catPick').innerHTML = `<label><input type="radio" name="cat" value="">없음</label>` + CATS.map(c => `<label><input type="radio" name="cat" value="${c.id}"><span class="dot" style="--c:${c.c}"></span>${c.name}</label>`).join('');
$('#remPick').innerHTML = REM.map(([n, l]) => `<label><input type="checkbox" name="rem" value="${n}">${l}</label>`).join('');
const radio = n => document.querySelector(`input[name=${n}]:checked`)?.value;
const setRadio = (n, v) => { const el = document.querySelector(`input[name=${n}][value="${v}"]`); if (el) el.checked = true; };
function lunarVal() { return { y: +$('#lY').value, m: +$('#lM').value, d: +$('#lD').value, leap: $('#lLeap').checked }; }
function lunarPreview() {
  const l = lunarVal();
  if (!(l.y >= 1000 && l.y <= 2050)) { $('#lPrev').textContent = '연도는 1000~2050 사이로 넣어 주세요.'; return null; }
  const s = D.lunarToSolar(l.y, l.m, l.d, l.leap, true);
  $('#lPrev').textContent = s ? `양력 ${D.fmt(s)}` : `${l.y}년에는 음력 ${l.leap ? '윤' : ''}${l.m}월 ${l.d}일이 없어요.`;
  return s;
}
['#lY', '#lM', '#lD', '#lLeap'].forEach(s => $(s).addEventListener('input', lunarPreview));
function syncForm() {
  const lunar = radio('cal') === 'lunar', count = radio('mode') === 'count';
  $('#solarBox').classList.toggle('hide', lunar); $('#lunarBox').classList.toggle('hide', !lunar);
  $('#ddayOpts').classList.toggle('hide', count);
  $('#remHint').textContent = (count ? '기념일 방식은 다음 100일·주년을 기준으로 알려줘요. ' : '') + (st.notify ? '' : '설정에서 알림을 켜야 울려요.');
}
document.querySelectorAll('input[name=cal]').forEach(r => r.addEventListener('change', () => {
  if (radio('cal') === 'lunar') { const l = D.solarToLunar($('#iDate').value) || D.solarToLunar(D.today()); $('#lY').value = l.y; $('#lM').value = l.m; $('#lD').value = l.d; $('#lLeap').checked = l.leap; lunarPreview(); }
  else { const s = lunarPreview(); if (s) $('#iDate').value = s; }
  syncForm();
}));
document.querySelectorAll('input[name=mode]').forEach(r => r.addEventListener('change', syncForm));
function openEdit(id) {
  editId = id || null; const it = st.items.find(i => i.id === id);
  $('#eTitle').textContent = it ? 'D-day 수정' : 'D-day 추가';
  $('#iTitle').value = it?.title || ''; $('#iDate').value = it?.date || ''; $('#iMemo').value = it?.memo || '';
  $('#iPin').checked = !!it?.pinned; $('#iRepeat').checked = it?.repeat === 'yearly'; $('#iStart').value = it?.start || '';
  setRadio('cal', it?.cal || 'solar'); setRadio('mode', it?.mode || 'dday'); setRadio('cat', it?.cat || '');
  document.querySelectorAll('input[name=rem]').forEach(c => c.checked = !!it?.remind?.includes(+c.value));
  const l = it?.lunar || D.solarToLunar(it?.date || D.today()) || { y: D.parse(D.today()).y, m: 1, d: 1, leap: false };
  $('#lY').value = l.y; $('#lM').value = l.m; $('#lD').value = l.d; $('#lLeap').checked = l.leap; lunarPreview();
  $('#eErr').textContent = ''; syncForm(); open($('#dEdit')); setTimeout(() => $('#iTitle').focus(), 50);
}
$('#chips').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) $('#iDate').value = D.addDays(D.today(), +b.dataset.d); });
$('#fEdit').addEventListener('submit', e => {
  e.preventDefault();
  const err = m => { $('#eErr').textContent = m; return false; };
  const title = $('#iTitle').value.trim(); if (!title) { err('이름을 입력해 주세요.'); $('#iTitle').focus(); return; }
  const cal = radio('cal'), mode = radio('mode');
  let date, lunar = null;
  if (cal === 'lunar') { lunar = lunarVal(); date = lunarPreview(); if (!date) return err('음력 날짜를 확인해 주세요.'); }
  else { date = $('#iDate').value; if (!D.isYmd(date)) { $('#iDate').focus(); return err('날짜를 골라 주세요.'); } }
  const start = mode === 'dday' ? $('#iStart').value : '';
  if (start && start >= date && !$('#iRepeat').checked) return err('시작일은 D-day보다 앞이어야 해요.');
  const data = norm({
    id: editId || uid(), created: st.items.find(i => i.id === editId)?.created || Date.now(), archived: st.items.find(i => i.id === editId)?.archived,
    title, date, cal, lunar, mode, repeat: mode === 'dday' && $('#iRepeat').checked ? 'yearly' : 'none', start,
    cat: radio('cat') || '', memo: $('#iMemo').value, pinned: $('#iPin').checked,
    remind: [...document.querySelectorAll('input[name=rem]:checked')].map(c => +c.value)
  });
  if (data.pinned) st.items.forEach(i => i.pinned = false);
  const idx = st.items.findIndex(i => i.id === editId);
  if (idx >= 0) st.items[idx] = data; else st.items.push(data);
  st.sample = false; save(); render(); $('#dEdit').close();
  if (viewId === data.id && $('#dView').open) openView(data.id);
  if (data.remind.length && !st.notify) toast('알림을 받으려면 설정에서 알림을 켜 주세요');
});

/* ---------- 상세 ---------- */
function openView(id) {
  const it = st.items.find(i => i.id === id); if (!it) return; viewId = id;
  const v = V(it), c = catOf(it.cat), dlg = $('#dView');
  dlg.style.cssText = c ? `--cc:${c.c}` : '';
  $('#vTitle').textContent = it.title;
  const lun = D.solarToLunar(v.date);
  const k = v.k, wk = k > 0 ? `${D.num(Math.floor(k / 7))}주 ${k % 7}일 남음` : '';
  let list = '';
  if (it.mode === 'count') {
    const all = D.milestones(it), up = all.filter(m => m.k >= 0).slice(0, 8), past = all.filter(m => m.k < 0).reverse();
    list = `<div class="sec"><h3>다가오는 기념일</h3><ul class="ml">${up.map(m => `<li><b>${esc(m.label)}</b><span>${D.fmt(m.date)}</span><em>${m.k ? 'D-' + D.num(m.k) : '오늘'}</em></li>`).join('')}</ul>
      ${past.length ? `<button class="linkbtn" id="vPast">${showPast ? '지난 기념일 접기' : `지난 기념일 ${past.length}개 보기`}</button>${showPast ? `<ul class="ml">${past.map(m => `<li class="pastm"><b>${esc(m.label)}</b><span>${D.fmt(m.date)}</span><em>D+${D.num(-m.k)}</em></li>`).join('')}</ul>` : ''}` : ''}</div>`;
  } else if (it.repeat === 'yearly') {
    list = `<div class="sec"><h3>다음 회차</h3><ul class="ml">${D.upcomingYears(it, 5).map(m => `<li><b>${esc(m.label)}</b><span>${D.fmt(m.date)}</span><em>${m.k ? 'D-' + D.num(m.k) : '오늘'}</em></li>`).join('')}</ul></div>`;
  }
  $('#vBody').innerHTML = `<div class="vbig">${esc(v.big)}</div>${barHTML(it)}
    <dl class="kv">
      <dt>양력</dt><dd>${D.fmt(v.date)}${wk ? ` · ${wk}` : ''}</dd>
      ${lun ? `<dt>음력</dt><dd>${lun.y}년 ${esc(D.lunarText(lun).replace('음력 ', ''))}${it.cal === 'lunar' ? ' (음력으로 입력)' : ''}</dd>` : ''}
      <dt>방식</dt><dd>${it.mode === 'count' ? '기념일 (그날을 1일째로)' : 'D-day'}${it.repeat === 'yearly' ? ` · 매년 반복${v.n > 0 ? ` · ${v.n}주년` : ''}` : ''}</dd>
      ${it.mode === 'count' ? `<dt>시작</dt><dd>${D.fmt(it.date)}</dd>` : it.start ? `<dt>시작일</dt><dd>${D.fmt(it.start)}</dd>` : ''}
      ${c ? `<dt>카테고리</dt><dd><span class="dot" style="--c:${c.c};display:inline-block;margin-right:6px"></span>${c.name}</dd>` : ''}
      <dt>알림</dt><dd>${it.remind.length ? REM.filter(r => it.remind.includes(r[0])).map(r => r[1]).join(', ') + (st.notify ? '' : ' (설정에서 알림 꺼짐)') : '없음'}</dd>
      ${it.memo ? `<dt>메모</dt><dd>${esc(it.memo)}</dd>` : ''}
    </dl>${list}
    <div class="row">
      <button class="btn sm" data-v="pin">${it.pinned ? '고정 해제' : '대표로 고정'}</button>
      <button class="btn sm" data-v="arch">${it.archived ? '보관함에서 꺼내기' : '보관'}</button>
      <button class="btn sm" data-v="del">삭제</button>
      <button class="btn sm" data-v="share">공유</button>
      <button class="btn sm pri" data-v="edit">수정</button>
    </div>`;
  open(dlg);
}
$('#vBody').addEventListener('click', e => {
  if (e.target.id === 'vPast') { showPast = !showPast; return openView(viewId); }
  const b = e.target.closest('[data-v]'); if (!b) return;
  const a = b.dataset.v, it = st.items.find(i => i.id === viewId); if (!it) return;
  if (a === 'edit') return openEdit(it.id);
  if (a === 'share') return openShare(it.id);
  $('#dView').close();
  act(a, it);
});
$('#dView').addEventListener('close', () => { showPast = false; });

/* ---------- 카드 동작 ---------- */
function act(a, it) {
  if (a === 'pin') { const v = !it.pinned; st.items.forEach(i => i.pinned = false); it.pinned = v; if (v) it.archived = false; save(); render(); return; }
  if (a === 'arch') {
    it.archived = !it.archived; if (it.archived) it.pinned = false; save(); render();
    toast(it.archived ? `‘${it.title}’ 보관함으로 옮겼어요` : `‘${it.title}’ 꺼냈어요`, () => { it.archived = !it.archived; save(); render(); });
    return;
  }
  if (a === 'del') {
    st.items = st.items.filter(i => i.id !== it.id); st.trash.unshift({ ...it, pinned: false, deletedAt: Date.now() }); save(); render();
    toast(`‘${it.title}’ 휴지통으로 옮겼어요`, () => restore(it.id));
  }
}
$('#grid').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const id = b.closest('.card').dataset.id, it = st.items.find(i => i.id === id); if (!it) return;
  const a = b.dataset.a;
  if (a === 'open') return openView(id);
  if (a === 'edit') return openEdit(id);
  if (a === 'share') return openShare(id);
  act(a, it);
});
$('#hero').addEventListener('click', e => { if (e.target.closest('[data-act=new]')) openEdit(); else { const f = featured(); if (f) openView(f.id); } });
$('#hero').style.cursor = 'pointer';

/* ---------- 휴지통 ---------- */
function restore(id) {
  const t = st.trash.find(x => x.id === id); if (!t) return;
  st.trash = st.trash.filter(x => x.id !== id); delete t.deletedAt;
  if (st.items.some(i => i.id === t.id)) t.id = uid();
  st.items.push(t); save(); render(); drawTrash();
}
function drawTrash() {
  const left = t => Math.max(1, Math.ceil((t.deletedAt + KEEP * 864e5 - Date.now()) / 864e5));
  $('#tList').innerHTML = st.trash.length ? st.trash.map(t => `<li data-id="${esc(t.id)}"><div class="t"><b>${esc(t.title)}</b><span>${D.fmt(t.date)} · ${left(t)}일 후 자동 삭제</span></div><button class="rs" data-t="rs">복원</button><button data-t="rm">영구 삭제</button></li>`).join('')
    : '<li style="justify-content:center;color:var(--sub);border:0;padding:28px 0">휴지통이 비어 있어요.</li>';
  $('#bEmpty').disabled = !st.trash.length;
}
$('#tList').addEventListener('click', async e => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  const id = b.closest('li').dataset.id, t = st.trash.find(x => x.id === id); if (!t) return;
  if (b.dataset.t === 'rs') { restore(id); toast(`‘${t.title}’ 복원했어요`); return; }
  $('#dTrash').close();
  if (await ask(`‘${t.title}’을(를) 영구 삭제할까요? 되돌릴 수 없어요.`)) { st.trash = st.trash.filter(x => x.id !== id); save(); render(); }
  drawTrash(); open($('#dTrash'));
});
$('#bEmpty').addEventListener('click', async () => {
  $('#dTrash').close();
  if (await ask(`휴지통의 ${st.trash.length}개 항목을 모두 영구 삭제할까요? 되돌릴 수 없어요.`, '모두 삭제')) { st.trash = []; save(); render(); }
  drawTrash(); open($('#dTrash'));
});

/* ---------- 공유 카드 이미지 ---------- */
async function makeImage(it) {
  try { await Promise.all([document.fonts.load('400 200px "Black Han Sans"'), document.fonts.load('700 60px "Noto Sans KR"'), document.fonts.load('400 40px "Noto Sans KR"')]); } catch (e) {}
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), cs = getComputedStyle(document.documentElement);
  const c = catOf(it.cat), ac = c ? c.c : (cs.getPropertyValue('--ac').trim() || '#e5322d'), v = V(it);
  const NUM = '"Black Han Sans","Noto Sans KR",sans-serif', TXT = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  x.fillStyle = ac; x.fillRect(0, 0, W, H);
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  // 일력 종이
  x.save(); x.shadowColor = 'rgba(0,0,0,.22)'; x.shadowBlur = 40; x.shadowOffsetY = 16; x.fillStyle = '#fff'; rr(90, 170, 900, 1000, 48); x.fill(); x.restore();
  x.fillStyle = ac; rr(90, 170, 900, 120, 48); x.fill(); x.fillRect(90, 240, 900, 50);
  for (const cx of [330, 750]) { x.fillStyle = '#1a1a1a'; x.beginPath(); x.arc(cx, 170, 26, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(cx - 7, 162, 8, 0, 7); x.fill(); }
  x.fillStyle = '#fff'; x.font = `700 44px ${TXT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(c ? c.name : it.mode === 'count' ? '기념일' : 'D-day', W / 2, 250);
  // 제목 줄 나누기(최대 2줄) → 전체 높이를 재서 종이 안에서 세로 가운데 정렬
  x.font = `700 68px ${TXT}`;
  const lines = ['']; for (const ch of it.title) { const t = lines[lines.length - 1] + ch; if (x.measureText(t).width > 780 && lines.length < 2) lines.push(ch); else lines[lines.length - 1] = t; }
  if (x.measureText(lines[lines.length - 1]).width > 780) { let s = lines[lines.length - 1]; while (x.measureText(s + '…').width > 780) s = s.slice(0, -1); lines[lines.length - 1] = s + '…'; }
  let fs = 300; x.font = `400 ${fs}px ${NUM}`; while (x.measureText(v.big).width > 780 && fs > 80) { fs -= 10; x.font = `400 ${fs}px ${NUM}`; }
  const p = D.progress(it), blockH = fs * .78 + 120 + (lines.length - 1) * 84 + 70 + (p ? 144 : 0);
  let y = 290 + (880 - blockH) / 2 + fs * .78;
  x.fillStyle = v.cls === 'past' ? '#8a8a8a' : ac; x.textBaseline = 'alphabetic'; x.fillText(v.big, W / 2, y);
  y += 120; x.fillStyle = '#141414'; x.font = `700 68px ${TXT}`; lines.forEach(l => { x.fillText(l, W / 2, y); y += 84; });
  x.fillStyle = '#6b6b6b'; x.font = `400 42px ${TXT}`;
  const sub = [D.fmt(v.date)]; if (it.cal === 'lunar') sub.push(D.lunarText(D.solarToLunar(v.date) || it.lunar)); if (it.repeat === 'yearly' && v.n > 0) sub.push(v.n + '주년');
  x.fillText(sub.join(' · '), W / 2, y + 6);
  if (p) { y += 70; x.fillStyle = '#ececea'; rr(190, y, 700, 22, 11); x.fill(); x.fillStyle = ac; rr(190, y, Math.max(22, 700 * p.pct / 100), 22, 11); x.fill(); x.fillStyle = '#6b6b6b'; x.font = `500 34px ${TXT}`; x.fillText(`${Math.floor(p.pct)}% 지나왔어요`, W / 2, y + 74); }
  x.fillStyle = 'rgba(255,255,255,.92)'; x.font = `700 38px ${TXT}`; x.fillText('디데이 달력', W / 2, 1250);
  x.font = `400 30px ${TXT}`; x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText(`${D.fmtShort(D.today())} 기준`, W / 2, 1298);
  return new Promise(r => cv.toBlob(r, 'image/png'));
}
const shareText = it => { const v = V(it); return `${it.title} ${v.big} (${D.fmt(v.date)})`; };
async function openShare(id) {
  const it = st.items.find(i => i.id === id); if (!it) return; shareItem = it;
  $('#shot').removeAttribute('src'); open($('#dShare'));
  shareBlob = await makeImage(it);
  if (shareBlob) $('#shot').src = URL.createObjectURL(shareBlob);
  const f = shareBlob && new File([shareBlob], 'dday.png', { type: 'image/png' });
  $('#sShare').classList.toggle('hide', !(f && navigator.canShare && navigator.canShare({ files: [f] })));
}
function download(blob, name) {
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true; } catch (e) { return false; }
}
const safe = s => s.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 30);
$('#sSave').addEventListener('click', () => { if (shareBlob) download(shareBlob, `dday_${safe(shareItem.title)}.png`); });
$('#sShare').addEventListener('click', async () => {
  try { await navigator.share({ files: [new File([shareBlob], 'dday.png', { type: 'image/png' })], title: shareItem.title, text: shareText(shareItem) }); }
  catch (e) { if (e.name !== 'AbortError') toast('공유할 수 없어요. 이미지 저장을 써 주세요.'); }
});
$('#sCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(shareText(shareItem)); toast('문구를 복사했어요'); } catch (e) { toast(shareText(shareItem)); } });

/* ---------- 설정: 알림 ---------- */
$('#nHour').innerHTML = Array.from({ length: 17 }, (_, i) => i + 6).map(h => `<option value="${h}">${h < 12 ? '오전 ' + h : h === 12 ? '낮 12' : '오후 ' + (h - 12)}시</option>`).join('');
function drawNotify() {
  const sup = 'Notification' in self, perm = sup ? Notification.permission : 'unsupported';
  $('#nHour').value = st.hour;
  $('#nStatus').textContent = !sup ? '이 브라우저(또는 지금 화면)에서는 알림을 쓸 수 없어요. 앱으로 설치해서 열어 보세요.'
    : perm === 'denied' ? '알림이 차단돼 있어요. 브라우저의 사이트 설정에서 알림을 허용해 주세요.'
    : st.notify && perm === 'granted' ? `켜짐 · 매일 ${$('#nHour').selectedOptions[0].text} 이후 알려줘요.` : '꺼짐';
  $('#nOn').textContent = st.notify && perm === 'granted' ? '알림 끄기' : '알림 켜기';
  $('#nOn').disabled = !sup || perm === 'denied'; $('#nTest').disabled = !(st.notify && perm === 'granted');
}
async function showNote(d) {
  const opt = { body: d.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: d.key, data: { id: d.id } };
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) { await reg.showNotification(d.title, opt); return; } } catch (e) {}
  try { new Notification(d.title, opt); } catch (e) {}
}
async function checkNotify() {
  if (!st.notify || !('Notification' in self) || Notification.permission !== 'granted') return;
  try { await mirror(); await D.notifyDue(showNote); } catch (e) {}
}
async function registerPeriodic() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration(); if (!reg || !('periodicSync' in reg)) return;
    const s = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (s.state === 'granted') await reg.periodicSync.register('dday-check', { minInterval: 6 * 3600e3 });
  } catch (e) {}
}
$('#nOn').addEventListener('click', async () => {
  if (st.notify && Notification.permission === 'granted') { st.notify = false; save(); drawNotify(); return; }
  let p = 'denied'; try { p = await Notification.requestPermission(); } catch (e) {}
  if (p === 'granted') { st.notify = true; save(); drawNotify(); registerPeriodic(); checkNotify(); toast('알림을 켰어요'); }
  else { drawNotify(); toast('알림 권한을 받지 못했어요'); }
});
$('#nHour').addEventListener('change', e => { st.hour = +e.target.value; save(); drawNotify(); checkNotify(); });
$('#nTest').addEventListener('click', () => { const f = featured(); showNote({ title: f ? `${V(f).big} · ${f.title}` : '디데이 달력', body: '알림이 이렇게 와요.', key: 'test' + Date.now(), id: f?.id }); });

/* ---------- 설정: 백업·복원 ---------- */
const backupJSON = () => JSON.stringify({ app: 'dday', version: 2, exportedAt: new Date().toISOString(), items: st.items, trash: st.trash, settings: { palette: st.palette, sort: st.sort, hour: st.hour } }, null, 1);
$('#bkSave').addEventListener('click', () => {
  const ok = download(new Blob([backupJSON()], { type: 'application/json' }), `dday-backup-${D.today()}.json`);
  $('#bkMsg').textContent = ok ? `항목 ${st.items.length}개를 백업 파일로 저장했어요.` : '파일 저장이 막혀 있어요. ‘백업 내용 복사’를 써 주세요.';
});
$('#bkCopy').addEventListener('click', async () => {
  const s = backupJSON();
  try { await navigator.clipboard.writeText(s); $('#bkMsg').textContent = '백업 내용을 복사했어요. 메모장이나 메일에 붙여 보관하세요.'; }
  catch (e) { $('#bkText').value = s; $('#bkText').select(); $('#bkMsg').textContent = '자동 복사가 막혀서 아래 칸에 넣어 두었어요. 직접 복사해 주세요.'; }
});
async function importText(text) {
  let o; try { o = JSON.parse(text); } catch (e) { $('#bkMsg').textContent = '백업 형식이 아니에요. 내용을 다시 확인해 주세요.'; return; }
  const items = (Array.isArray(o) ? o : o.items || []).filter(i => i && i.title && i.date).map(norm);
  if (!items.length) { $('#bkMsg').textContent = '불러올 항목이 없어요.'; return; }
  if (radio('bkMode') === 'replace') {
    $('#dSet').close();
    const ok = await ask(`지금 목록(${st.items.length}개)을 백업의 ${items.length}개로 바꿀까요? 지금 목록은 휴지통으로 옮겨져요.`, '덮어쓰기');
    open($('#dSet')); if (!ok) return;
    st.trash = [...st.items.map(i => ({ ...i, deletedAt: Date.now() })), ...st.trash];
    st.items = items; if (Array.isArray(o.trash)) st.trash.push(...o.trash.filter(i => i && i.title && i.date).map(norm).filter(i => i.deletedAt));
    if (o.settings) { if (PAL.some(p => p.id === o.settings.palette)) st.palette = o.settings.palette; if (+o.settings.hour) st.hour = +o.settings.hour; }
    $('#bkMsg').textContent = `${items.length}개로 바꿨어요. 예전 목록은 휴지통에 있어요.`;
  } else {
    const have = new Set(st.items.map(i => i.id)), add = items.filter(i => !have.has(i.id));
    st.items.push(...add); $('#bkMsg').textContent = add.length ? `${add.length}개를 더했어요. (이미 있는 ${items.length - add.length}개는 건너뜀)` : '모두 이미 있는 항목이라 더할 게 없어요.';
  }
  if (st.items.filter(i => i.pinned).length > 1) st.items.forEach((i, n) => { if (n) i.pinned = false; });
  st.sample = false; save(); applyTheme(); render();
}
$('#bkFile').addEventListener('change', async e => { const f = e.target.files[0]; if (f) await importText(await f.text()); e.target.value = ''; });
$('#bkLoad').addEventListener('click', () => { const t = $('#bkText').value.trim(); if (t) importText(t); else $('#bkMsg').textContent = '먼저 백업 내용을 붙여넣어 주세요.'; });
$('#bArchPast').addEventListener('click', () => {
  const list = active().filter(i => i.mode === 'dday' && i.repeat !== 'yearly' && V(i).k < 0);
  if (!list.length) { toast('보관할 지난 D-day가 없어요'); return; }
  list.forEach(i => { i.archived = true; i.pinned = false; }); save(); render();
  toast(`${list.length}개를 보관함으로 옮겼어요`, () => { list.forEach(i => i.archived = false); save(); render(); });
});

/* ---------- 상단·도구 ---------- */
$('#bAdd').addEventListener('click', () => openEdit());
$('#bTrash').addEventListener('click', () => { drawTrash(); open($('#dTrash')); });
$('#bTheme').addEventListener('click', () => { drawSwatches(); open($('#dTheme')); });
$('#bSet').addEventListener('click', () => { drawNotify(); $('#bkMsg').textContent = ''; open($('#dSet')); });
$('#q').addEventListener('input', render);
$('#sort').addEventListener('change', e => { st.sort = e.target.value; save(); render(); });
$('#filters').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { st.cat = b.dataset.cat; render(); } });
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { st.tab = b.dataset.tab; st.cat = 'all'; render(); }));
document.addEventListener('keydown', e => { if (e.key === 'n' && !e.target.closest('input,textarea,select,dialog')) { e.preventDefault(); openEdit(); } });

/* ---------- PWA ---------- */
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
$('#instTip').innerHTML = standalone ? '<b>앱으로 실행 중이에요.</b> 인터넷 없이도 열려요.'
  : ios ? '<b>홈 화면에 추가하기</b><br>Safari 아래쪽 공유 버튼 → ‘홈 화면에 추가’를 누르면 앱처럼 쓸 수 있어요.'
  : '<b>앱으로 설치하기</b><br>주소창의 설치 아이콘이나 위쪽 ‘설치’ 버튼을 누르면 앱처럼 쓸 수 있어요. (HTTPS로 배포한 주소에서 동작해요)';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#bInstall').classList.remove('hide'); });
$('#bInstall').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) {} deferred = null; $('#bInstall').classList.add('hide'); });
addEventListener('appinstalled', () => { $('#bInstall').classList.add('hide'); toast('앱을 설치했어요'); registerPeriodic(); });
try { if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then(registerPeriodic).catch(() => {}); } catch (e) {}
// 알림을 눌러 열었을 때 해당 항목 보여주기
try { navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.open) openView(e.data.open); }); } catch (e) {}
const openParam = location.hash.match(/^#item-(.+)$/);

/* ---------- 자정·알림 주기 확인 ---------- */
const tick = () => { const t = D.today(); if (t !== lastDay) { lastDay = t; render(); } checkNotify(); };
setInterval(tick, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

load(); purge(); applyTheme(); render(); mirror().then(checkNotify);
if (openParam) openView(openParam[1]);
}
