/* Ghi âm biên bản — ghi âm cuộc họp, chuyển chữ trên máy, xuất biên bản. */
(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const pad = (n) => String(n).padStart(2, '0');
const hms = (s) => { s = Math.max(0, Math.floor(s)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
const SEG_SECONDS = 300;      // mỗi đoạn ghi 5 phút, để tệp gọn và không mất nhiều khi có sự cố
const CHUNK_MS = 5000;        // lưu xuống máy 5 giây một lần

function toast(t, ms = 3000) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), ms); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtDate(ms) { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function gioPhut(ms) { const d = new Date(ms); return `${d.getHours()} giờ ${pad(d.getMinutes())} phút`; }
function localISO(ms) { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

// ---------------- Lưu trữ (IndexedDB) ----------------
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('ghi-am-bien-ban', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('meetings', { keyPath: 'id' });
        const c = d.createObjectStore('chunks', { keyPath: 'k', autoIncrement: true });
        c.createIndex('m', 'm');
      };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const q = fn(t.objectStore(store));
      t.oncomplete = () => res(q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  put(s, v) { return this.req(s, 'readwrite', (o) => o.put(v)); },
  get(s, k) { return this.req(s, 'readonly', (o) => o.get(k)); },
  all(s) { return this.req(s, 'readonly', (o) => o.getAll()); },
  del(s, k) { return this.req(s, 'readwrite', (o) => o.delete(k)); },
  chunks(m) { return this.req('chunks', 'readonly', (o) => o.index('m').getAll(m)); },
  delChunks(m) {
    return new Promise((res, rej) => {
      const t = this.db.transaction('chunks', 'readwrite'); const o = t.objectStore('chunks');
      const r = o.index('m').openKeyCursor(IDBKeyRange.only(m));
      r.onsuccess = () => { const c = r.result; if (c) { o.delete(c.primaryKey); c.continue(); } };
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  },
};

// ---------------- Cài đặt ----------------
const SET_KEY = 'gab-settings';
const settings = Object.assign({ model: 'base', gpu: false, auto: false, live: false, d: {} }, (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })());
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* bỏ qua */ } }
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
const isMobile = isIOS || isAndroid;
if (!localStorage.getItem(SET_KEY)) settings.model = isMobile ? 'base' : 'small';

// ---------------- Điều hướng ----------------
let curMeeting = null;
function show(id) {
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === id));
  window.scrollTo(0, 0);
  if (id === 'vHome') renderList();
  if (id === 'vSet') renderSettings();
}
$('#goHome').onclick = () => { if (!Rec.active) show('vHome'); };
$('#btnSet').onclick = () => { if (!Rec.active) show('vSet'); else toast('Đang ghi. Dừng ghi rồi mới mở cài đặt.'); };

// ---------------- Danh sách cuộc họp ----------------
async function renderList() {
  const ms = (await DB.all('meetings')).sort((a, b) => b.created - a.created);
  const el = $('#mList');
  if (!ms.length) { el.innerHTML = '<div class="empty">Chưa có cuộc họp nào. Bấm "Bắt đầu ghi" khi vào họp.</div>'; return; }
  el.innerHTML = ms.map((m) => {
    const st = m.status === 'rec' ? '<span class="badge w">Bị ngắt, chưa dừng</span>'
      : m.trDoneAll ? '<span class="badge ok">Đã có bản chữ</span>' : '<span class="badge">Chưa chuyển chữ</span>';
    return `<div class="card" data-id="${esc(m.id)}" tabindex="0"><div class="sp"><div class="t">${esc(m.title || 'Cuộc họp chưa đặt tên')}</div><div class="m">${fmtDate(m.created)} · ${hms(m.dur || 0)}</div></div>${st}</div>`;
  }).join('');
  el.querySelectorAll('.card').forEach((c) => { c.onclick = () => openMeeting(c.dataset.id); c.onkeydown = (e) => { if (e.key === 'Enter') openMeeting(c.dataset.id); }; });
}

// ---------------- Ghi âm ----------------
const Rec = { active: false, paused: false, stream: null, mr: null, m: null, seg: -1, idx: 0, segAcc: 0, segT: 0, accBefore: 0, runT: 0, tick: null, wake: null, ac: null, an: null, raf: 0, live: null, liveOn: false, restarting: false };

function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const t of ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']) {
    try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (e) { /* bỏ qua */ }
  }
  return '';
}
function elapsed() { return Rec.accBefore + (Rec.paused || !Rec.runT ? 0 : (performance.now() - Rec.runT) / 1000); }
function segElapsed() { return Rec.segAcc + (Rec.paused || !Rec.segT ? 0 : (performance.now() - Rec.segT) / 1000); }

async function getMic() {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
}

async function startRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || pickMime() === null) {
    alert('Trình duyệt này không ghi âm được. Hãy mở bằng Chrome, Edge hoặc Safari bản mới.'); return;
  }
  let stream;
  try { stream = await getMic(); }
  catch (e) { alert('Chưa được phép dùng micro. Hãy cho phép micro cho trang này trong cài đặt trình duyệt rồi thử lại.'); return; }
  const now = Date.now();
  const m = { id: 'm' + now, created: now, start: now, end: null, dur: 0, title: '', segs: [], marks: [], tr: [], trDoneSegs: [], trText: '', live: [], bb: null, status: 'rec' };
  await DB.put('meetings', m);
  Object.assign(Rec, { active: true, paused: false, m, stream, seg: -1, accBefore: 0, runT: performance.now() });
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* bỏ qua */ }
  $('#recTitle').value = ''; $('#markText').value = ''; $('#markList').textContent = ''; $('#liveText').textContent = '';
  $('#btnPause').textContent = 'Tạm dừng';
  show('vRec');
  newSegment();
  meter(stream);
  wakeLock();
  Rec.tick = setInterval(onTick, 500);
  if (settings.live) startLive();
  setStatus();
}

function newSegment() {
  const mime = pickMime();
  let mr;
  try { mr = new MediaRecorder(Rec.stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined); }
  catch (e) { mr = new MediaRecorder(Rec.stream); }
  const m = Rec.m; const seg = m.segs.length;
  m.segs.push({ n: seg, mime: mr.mimeType || mime || 'audio/webm', at: Math.round(elapsed()), dur: 0, src: 'rec' });
  let idx = 0;
  const segInfo = m.segs[seg];
  mr.ondataavailable = (e) => {
    if (e.data && e.data.size) DB.put('chunks', { m: m.id, seg, i: idx++, b: e.data }).catch(() => toast('Không lưu được âm thanh xuống máy. Bộ nhớ có thể đã đầy.', 6000));
  };
  mr.onerror = () => { if (Rec.active) recover('Bộ ghi báo lỗi'); };
  const old = Rec.mr;
  mr.start(CHUNK_MS);
  Rec.mr = mr; Rec.seg = seg; Rec.segAcc = 0; Rec.segT = performance.now(); Rec.segInfo = segInfo;
  if (old && old.state !== 'inactive') { try { old.stop(); } catch (e) { /* bỏ qua */ } }
  DB.put('meetings', m);
}

function closeSegmentDur() { if (Rec.segInfo) Rec.segInfo.dur = Math.round(segElapsed()); }

function onTick() {
  const t = elapsed();
  $('#recTime').textContent = hms(t);
  if (!Rec.paused && segElapsed() >= SEG_SECONDS && !Rec.restarting) { closeSegmentDur(); newSegment(); }
  const m = Rec.m; m.dur = Math.round(t);
  if (Math.floor(t) % 10 === 0) { closeSegmentDur(); DB.put('meetings', m); }
  // Micro bị ngắt (iPhone khóa máy, máy khác chiếm micro…)
  const tr = Rec.stream && Rec.stream.getAudioTracks()[0];
  if (!Rec.restarting && document.visibilityState === 'visible' && (!tr || tr.readyState === 'ended' || (Rec.mr && Rec.mr.state === 'inactive'))) recover('Micro bị ngắt');
  setStatus();
}

async function recover(why) {
  if (Rec.restarting || !Rec.active) return;
  Rec.restarting = true;
  try {
    closeSegmentDur();
    try { if (Rec.mr && Rec.mr.state !== 'inactive') Rec.mr.stop(); } catch (e) { /* bỏ qua */ }
    try { Rec.stream && Rec.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* bỏ qua */ }
    Rec.stream = await getMic();
    Rec.mr = null;
    if (Rec.paused) { Rec.paused = false; Rec.runT = performance.now(); $('#btnPause').textContent = 'Tạm dừng'; }
    newSegment();
    meter(Rec.stream);
    addMark(`(Ghi tiếp sau khi bị gián đoạn: ${why.toLowerCase()})`, true);
    toast('Đã ghi tiếp. Phần ghi trước đó vẫn còn nguyên.', 5000);
  } catch (e) {
    toast('Không mở lại được micro. Bấm "Dừng và lưu" để giữ phần đã ghi.', 8000);
  } finally { Rec.restarting = false; }
}

function setStatus() {
  const el = $('#recStatus');
  if (!Rec.active) { el.textContent = ''; return; }
  const n = Rec.m.segs.length;
  el.innerHTML = Rec.paused ? '<b>Đang tạm dừng</b>'
    : `<span class="dot"></span><b>Đang ghi</b> · đã lưu xuống máy${Rec.wake ? ' · màn hình được giữ sáng' : ''}${n > 1 ? ` · ${n} đoạn` : ''}`;
}

function meter(stream) {
  try {
    if (Rec.ac) { try { Rec.ac.close(); } catch (e) { /* bỏ qua */ } }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = new AC(); const src = ac.createMediaStreamSource(stream); const an = ac.createAnalyser();
    an.fftSize = 1024; src.connect(an); Rec.ac = ac; Rec.an = an;
    const buf = new Float32Array(an.fftSize);
    cancelAnimationFrame(Rec.raf);
    const draw = () => {
      if (!Rec.active) return;
      an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      const db = 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-6);
      $('#recLvl').style.width = Math.max(0, Math.min(100, (db + 60) * 1.8)) + '%';
      Rec.raf = requestAnimationFrame(draw);
    };
    draw();
  } catch (e) { /* đồng hồ âm lượng không quan trọng */ }
}

async function wakeLock() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible') { Rec.wake = await navigator.wakeLock.request('screen'); Rec.wake.addEventListener('release', () => { Rec.wake = null; setStatus(); }); } }
  catch (e) { Rec.wake = null; }
  setStatus();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Rec.active) {
    if (!Rec.wake) wakeLock();
    if (Rec.ac && Rec.ac.state === 'suspended') Rec.ac.resume().catch(() => {});
    setTimeout(onTick, 300);
    // iPhone tắt tiếng micro khi trang ở nền; mở lại mà micro vẫn tắt tiếng thì xin micro mới.
    setTimeout(() => { const tr = Rec.stream && Rec.stream.getAudioTracks()[0]; if (Rec.active && !Rec.paused && tr && tr.muted) recover('Micro bị tắt khi máy khóa'); }, 2500);
  }
});
window.addEventListener('beforeunload', (e) => { if (Rec.active) { e.preventDefault(); e.returnValue = ''; } });

function togglePause() {
  if (!Rec.active || !Rec.mr) return;
  if (!Rec.paused) {
    try { Rec.mr.pause(); } catch (e) { /* bỏ qua */ }
    Rec.accBefore = elapsed(); Rec.segAcc = segElapsed(); Rec.paused = true;
    $('#btnPause').textContent = 'Ghi tiếp';
  } else {
    try { Rec.mr.resume(); } catch (e) { /* bỏ qua */ }
    Rec.runT = performance.now(); Rec.segT = performance.now(); Rec.paused = false;
    $('#btnPause').textContent = 'Tạm dừng';
  }
  setStatus();
}

function addMark(text, auto) {
  const t = Math.round(elapsed());
  Rec.m.marks.push({ t, text: text || 'Đánh dấu' });
  DB.put('meetings', Rec.m);
  $('#markList').innerHTML = Rec.m.marks.slice(-6).map((k) => `[${hms(k.t)}] ${esc(k.text)}`).join('<br>');
  if (!auto) toast('Đã đánh dấu ' + hms(t));
}

async function stopRecording() {
  if (!Rec.active) return;
  closeSegmentDur();
  const m = Rec.m; m.dur = Math.round(elapsed()); m.end = Date.now(); m.status = 'done';
  m.title = $('#recTitle').value.trim() || m.title;
  stopLive();
  const mr = Rec.mr;
  await new Promise((res) => {
    if (!mr || mr.state === 'inactive') return res();
    mr.addEventListener('stop', () => setTimeout(res, 150), { once: true });
    try { mr.stop(); } catch (e) { res(); }
    setTimeout(res, 4000);
  });
  try { Rec.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* bỏ qua */ }
  try { Rec.ac && Rec.ac.close(); } catch (e) { /* bỏ qua */ }
  try { Rec.wake && Rec.wake.release(); } catch (e) { /* bỏ qua */ }
  clearInterval(Rec.tick); cancelAnimationFrame(Rec.raf);
  Object.assign(Rec, { active: false, paused: false, stream: null, mr: null, ac: null, wake: null });
  // Bỏ đoạn rỗng (ví dụ dừng ngay sau khi chuyển đoạn)
  const ch = await DB.chunks(m.id); const has = new Set(ch.map((c) => c.seg));
  m.segs = m.segs.filter((s) => has.has(s.n));
  await DB.put('meetings', m);
  toast('Đã lưu cuộc họp.');
  await openMeeting(m.id);
  if (settings.auto && m.segs.length) { selectTab('tText'); transcribe(); }
}

$('#btnStart').onclick = startRecording;
$('#btnPause').onclick = togglePause;
$('#btnStop').onclick = stopRecording;
$('#btnMark').onclick = () => { if (!Rec.active) return; addMark($('#markText').value.trim()); $('#markText').value = ''; };
$('#markText').onkeydown = (e) => { if (e.key === 'Enter') $('#btnMark').click(); };
$('#recTitle').oninput = () => { if (Rec.m) { Rec.m.title = $('#recTitle').value.trim(); } };

// ---------------- Chữ trực tiếp (tùy chọn, dùng máy chủ của trình duyệt) ----------------
function startLive() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Trình duyệt này không có chữ trực tiếp. Âm thanh vẫn đang được ghi.', 5000); return; }
  $('#livePanel').hidden = false;
  const r = new SR(); r.lang = 'vi-VN'; r.continuous = true; r.interimResults = true;
  let tmp = '';
  const paint = () => { const el = $('#liveText'); el.innerHTML = Rec.m.live.slice(-30).map((x) => esc(x.text)).join(' ') + (tmp ? ` <span class="tmp">${esc(tmp)}</span>` : ''); el.scrollTop = el.scrollHeight; };
  r.onresult = (e) => {
    tmp = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) { const t = res[0].transcript.trim(); if (t) Rec.m.live.push({ t: Math.round(elapsed()), text: t }); }
      else tmp += res[0].transcript;
    }
    paint();
  };
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
      Rec.liveOn = false; toast('Máy này không chạy được chữ trực tiếp cùng lúc với ghi âm. Âm thanh vẫn đang được ghi.', 6000);
    }
  };
  r.onend = () => { if (Rec.active && Rec.liveOn) { try { r.start(); } catch (e) { /* bỏ qua */ } } };
  Rec.live = r; Rec.liveOn = true;
  try { r.start(); } catch (e) { /* bỏ qua */ }
}
function stopLive() { Rec.liveOn = false; try { Rec.live && Rec.live.stop(); } catch (e) { /* bỏ qua */ } Rec.live = null; $('#livePanel').hidden = true; }

// ---------------- Nhập tệp có sẵn ----------------
$('#btnImport').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = async (e) => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  const now = Date.now();
  const base = f.lastModified || now;
  const dur = await new Promise((res) => {
    const a = document.createElement('audio'); const u = URL.createObjectURL(f);
    a.preload = 'metadata'; a.src = u;
    a.onloadedmetadata = () => { const d = isFinite(a.duration) ? a.duration : 0; URL.revokeObjectURL(u); res(d); };
    a.onerror = () => { URL.revokeObjectURL(u); res(0); };
    setTimeout(() => res(0), 8000);
  });
  const m = { id: 'm' + now, created: now, start: dur ? base - dur * 1000 : base, end: base, dur: Math.round(dur), title: f.name.replace(/\.[^.]+$/, ''), segs: [{ n: 0, mime: f.type || 'audio/mp4', at: 0, dur: Math.round(dur), src: 'file', name: f.name }], marks: [], tr: [], trDoneSegs: [], trText: '', live: [], bb: null, status: 'done' };
  try {
    await DB.put('chunks', { m: m.id, seg: 0, i: 0, b: f });
    await DB.put('meetings', m);
  } catch (err) { alert('Không lưu được tệp vào máy. Bộ nhớ có thể đã đầy.'); return; }
  toast('Đã nhập tệp.');
  await openMeeting(m.id);
  selectTab('tText');
};

// ---------------- Xem một cuộc họp ----------------
const urls = [];
async function segBlob(m, n) {
  const ch = (await DB.chunks(m.id)).filter((c) => c.seg === n).sort((a, b) => a.i - b.i);
  const s = m.segs.find((x) => x.n === n);
  return new Blob(ch.map((c) => c.b), { type: (s && s.mime) || (ch[0] && ch[0].b.type) || 'audio/webm' });
}
function extOf(mime) { return /mp4|m4a|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : /mpeg|mp3/.test(mime) ? 'mp3' : /wav/.test(mime) ? 'wav' : 'webm'; }

async function openMeeting(id) {
  const m = await DB.get('meetings', id); if (!m) return;
  curMeeting = m;
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  $('#mTitle').value = m.title || '';
  $('#mMeta').textContent = `${fmtDate(m.start)} · dài ${hms(m.dur || 0)} · ${m.segs.length} đoạn âm thanh`;
  const list = $('#segList');
  if (!m.segs.length) list.innerHTML = '<div class="empty">Không có âm thanh.</div>';
  else {
    list.innerHTML = m.segs.map((s, i) => `<div class="seg"><div style="flex:0 0 130px"><b>Đoạn ${i + 1}</b><div class="note">từ ${hms(s.at)}${s.dur ? ' · ' + hms(s.dur) : ''}</div></div><audio controls preload="none" data-n="${s.n}"></audio></div>`).join('');
    for (const a of list.querySelectorAll('audio')) {
      const b = await segBlob(m, Number(a.dataset.n)); const u = URL.createObjectURL(b); urls.push(u); a.src = u;
    }
  }
  if (m.status === 'rec') {
    list.insertAdjacentHTML('afterbegin', '<div class="warn">Lần ghi này bị ngắt giữa chừng (đóng trình duyệt hoặc hết pin). Phần đã lưu vẫn nghe và chuyển chữ được.</div>');
    m.status = 'done'; if (!m.dur) m.dur = m.segs.reduce((a, s) => a + (s.dur || 0), 0); await DB.put('meetings', m);
  }
  $('#trText').value = m.trText || buildTranscript(m);
  $('#trBox').hidden = true;
  updateTrButton();
  fillBB(m);
  selectTab(m.trText || m.tr.length ? 'tBB' : 'tAudio');
  show('vMeet');
}
$('#mTitle').oninput = () => { if (curMeeting) { curMeeting.title = $('#mTitle').value.trim(); DB.put('meetings', curMeeting); } };

function selectTab(id) {
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
  $$('.tab').forEach((t) => t.classList.toggle('on', t.id === id));
}
$$('.tabs button').forEach((b) => { b.onclick = () => selectTab(b.dataset.tab); });

$('#btnDel').onclick = async () => {
  if (!curMeeting) return;
  if (!confirm('Xóa hẳn cuộc họp này, gồm âm thanh, bản chữ và biên bản? Không lấy lại được.')) return;
  if (Tr.busy && Tr.mid === curMeeting.id) Tr.stop = true;
  await DB.delChunks(curMeeting.id); await DB.del('meetings', curMeeting.id);
  curMeeting = null; toast('Đã xóa.'); show('vHome');
};

function download(blob, name) {
  const u = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
function fileBase(m) { const d = new Date(m.start); return `${(m.title || 'cuoc-hop').replace(/[\\/:*?"<>|]+/g, '').slice(0, 60)}_${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`; }
$('#btnDlAudio').onclick = async () => {
  const m = curMeeting; if (!m) return;
  for (let i = 0; i < m.segs.length; i++) {
    const s = m.segs[i]; const b = await segBlob(m, s.n);
    download(b, s.src === 'file' && s.name ? s.name : `${fileBase(m)}_doan-${i + 1}.${extOf(b.type)}`);
    await new Promise((r) => setTimeout(r, 600));
  }
};

// ---------------- Chuyển thành chữ ----------------
const HALLU = [/subscribe/i, /đăng ký kênh/i, /ghiền mì gõ/i, /cảm ơn các bạn đã (theo dõi|xem)/i, /hãy (like|đăng ký)/i, /la la school/i];
function clean(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  if (!t || HALLU.some((r) => r.test(t))) return '';
  // Gộp cụm lặp liên tiếp (lỗi hay gặp của mô hình khi gặp tiếng ồn)
  t = t.replace(/(\b.{2,40}?)(?:\s*\1){3,}/gi, '$1');
  return t;
}
function buildTranscript(m) {
  const items = [];
  for (const x of m.tr || []) if (x.text) items.push({ t: x.t, s: `[${hms(x.t)}] ${x.text}` });
  for (const k of m.marks || []) items.push({ t: k.t, s: `[${hms(k.t)}] >>> ${k.text}` });
  if (!(m.tr || []).length && (m.live || []).length) for (const x of m.live) items.push({ t: x.t, s: `[${hms(x.t)}] ${x.text}` });
  items.sort((a, b) => a.t - b.t);
  return items.map((x) => x.s).join('\n');
}
$('#trText').oninput = () => { if (curMeeting) { curMeeting.trText = $('#trText').value; clearTimeout(saveT); saveT = setTimeout(() => DB.put('meetings', curMeeting), 600); } };
let saveT = 0;

const Tr = { w: null, id: 0, cb: new Map(), busy: false, stop: false, mid: null };
function worker() {
  if (Tr.w) return Tr.w;
  Tr.w = new Worker('worker.js', { type: 'module' });
  Tr.w.onmessage = (e) => {
    const d = e.data;
    if (d.type === 'loading') { onLoading(d); return; }
    if (d.type === 'note') { toast(d.text, 5000); return; }
    const f = Tr.cb.get(d.id); if (f) { Tr.cb.delete(d.id); f(d); }
  };
  Tr.w.onerror = (e) => { for (const f of Tr.cb.values()) f({ type: 'err', error: e.message || 'Không chạy được bộ nhận dạng' }); Tr.cb.clear(); Tr.w = null; };
  return Tr.w;
}
function call(msg, transfer) {
  return new Promise((res, rej) => {
    const id = ++Tr.id; Tr.cb.set(id, (d) => d.type === 'err' ? rej(new Error(d.error)) : res(d));
    worker().postMessage({ ...msg, id }, transfer || []);
  });
}
let loadUI = null;
function onLoading(d) {
  const txt = d.total ? `Đang tải bộ nhận dạng tiếng Việt: ${(d.loaded / 1048576).toFixed(0)} / ${(d.total / 1048576).toFixed(0)} MB (chỉ tải lần đầu)` : 'Đang tải bộ nhận dạng…';
  if (loadUI) loadUI(txt, d.total ? d.loaded / d.total : 0);
}
function useGpu() { return !!(settings.gpu && navigator.gpu); }

async function decode16k(blob) {
  const buf = await blob.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac; try { ac = new AC({ sampleRate: 16000 }); } catch (e) { ac = new AC(); }
  let ab;
  try { ab = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }); }
  finally { try { ac.close(); } catch (e) { /* bỏ qua */ } }
  if (ab.sampleRate === 16000) {
    if (ab.numberOfChannels === 1) return ab.getChannelData(0);
    const out = new Float32Array(ab.length); const n = ab.numberOfChannels;
    for (let c = 0; c < n; c++) { const d = ab.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / n; }
    return out;
  }
  const len = Math.ceil(ab.duration * 16000);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oac = new OAC(1, len, 16000); const src = oac.createBufferSource(); src.buffer = ab; src.connect(oac.destination); src.start();
  const r = await oac.startRendering(); return r.getChannelData(0);
}

// Cắt thành đoạn ≤ 30 giây, cắt ở chỗ im lặng nhất.
function splitChunks(x) {
  const SR = 16000, out = []; let pos = 0;
  const rms = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
  while (pos < x.length) {
    if (x.length - pos <= 30 * SR) { out.push([pos, x.length]); break; }
    let best = pos + 29 * SR, bestV = Infinity;
    for (let c = pos + 18 * SR; c <= pos + 29.5 * SR - 0.3 * SR; c += 0.1 * SR) { const v = rms(c, c + 0.3 * SR); if (v < bestV) { bestV = v; best = c + 0.15 * SR; } }
    best = Math.floor(best); out.push([pos, best]); pos = best;
  }
  return out.filter(([a, b]) => b - a > 0.4 * SR);
}
function isSilent(x) {
  const F = 1600; let mx = 0;
  for (let i = 0; i + F <= x.length; i += F) { let s = 0; for (let j = i; j < i + F; j++) s += x[j] * x[j]; mx = Math.max(mx, Math.sqrt(s / F)); }
  return mx < 0.004;
}

function updateTrButton() {
  const m = curMeeting; if (!m) return;
  const done = new Set(m.trDoneSegs || []); const left = m.segs.filter((s) => !done.has(s.n)).length;
  const b = $('#btnTr');
  b.disabled = Tr.busy || !m.segs.length;
  b.textContent = Tr.busy ? 'Đang chuyển…' : !m.segs.length ? 'Không có âm thanh' : left === 0 ? 'Chuyển lại từ đầu' : (m.tr.length ? 'Chuyển tiếp phần còn lại' : 'Chuyển thành chữ');
  $('#btnTrStop').hidden = !Tr.busy;
}

async function transcribe() {
  const m = curMeeting; if (!m || Tr.busy) return;
  const done0 = new Set(m.trDoneSegs || []);
  if (m.segs.length && m.segs.every((s) => done0.has(s.n))) {
    if (!confirm('Chuyển lại từ đầu sẽ thay bản chữ hiện có, kể cả chỗ anh đã sửa. Tiếp tục?')) return;
    m.tr = []; m.trDoneSegs = []; m.trText = ''; m.trDoneAll = false;
  }
  if (m.trText && m.trText !== buildTranscript(m) && !confirm('Anh đã sửa bản chữ. Chuyển tiếp sẽ dựng lại bản chữ và mất chỗ đã sửa. Tiếp tục?')) return;
  Tr.busy = true; Tr.stop = false; Tr.mid = m.id;
  updateTrButton(); $('#trBox').hidden = false; $('#trText').readOnly = true;
  const bar = $('#trBar'), info = $('#trInfo');
  loadUI = (t, f) => { info.textContent = t; bar.style.width = (f * 100).toFixed(1) + '%'; };
  const model = settings.model, gpu = useGpu();
  try {
    loadUI('Đang chuẩn bị bộ nhận dạng…', 0);
    await call({ type: 'load', model, gpu });
    loadUI = null;
    const done = new Set(m.trDoneSegs || []);
    const todo = m.segs.filter((s) => !done.has(s.n));
    const total = todo.reduce((a, s) => a + (s.dur || 60), 0) || 1;
    let did = 0; const t0 = performance.now(); let audioDone = 0;
    for (const s of todo) {
      if (Tr.stop) break;
      info.textContent = `Đang đọc đoạn âm thanh ${m.segs.indexOf(s) + 1}/${m.segs.length}…`;
      let x;
      try { x = await decode16k(await segBlob(m, s.n)); }
      catch (e) { toast(`Không đọc được đoạn ${m.segs.indexOf(s) + 1}. Định dạng tệp có thể không hỗ trợ trên máy này.`, 7000); did += s.dur || 60; continue; }
      if (!s.dur) { s.dur = Math.round(x.length / 16000); }
      const parts = splitChunks(x);
      for (const [a, b] of parts) {
        if (Tr.stop) break;
        const sec = (b - a) / 16000;
        if (!isSilent(x.subarray(a, b))) {
          const audio = x.slice(a, b);
          const r = await call({ type: 'run', model, gpu, audio }, [audio.buffer]);
          const text = clean(r.text);
          if (text) {
            m.tr.push({ seg: s.n, t: Math.round(s.at + a / 16000), text }); m.trText = buildTranscript(m);
            if (curMeeting && curMeeting.id === m.id) { $('#trText').value = m.trText; $('#trText').scrollTop = $('#trText').scrollHeight; }
          }
        }
        did += sec; audioDone += sec;
        const spent = (performance.now() - t0) / 1000; const speed = audioDone / Math.max(spent, 0.1);
        const left = Math.max(0, total - did) / Math.max(speed, 0.01);
        bar.style.width = Math.min(100, did / total * 100).toFixed(1) + '%';
        info.textContent = `Đã chuyển ${hms(did)} / ${hms(total)} · còn khoảng ${left > 90 ? Math.round(left / 60) + ' phút' : Math.round(left) + ' giây'} · giữ trang này mở`;
      }
      if (!Tr.stop) { m.trDoneSegs.push(s.n); }
      await DB.put('meetings', m);
    }
    m.trDoneAll = m.segs.every((s) => m.trDoneSegs.includes(s.n));
    m.trText = buildTranscript(m); await DB.put('meetings', m);
    if (curMeeting && curMeeting.id === m.id) $('#trText').value = m.trText;
    info.textContent = Tr.stop ? 'Đã dừng. Bấm "Chuyển tiếp phần còn lại" để làm tiếp.' : m.tr.length ? 'Xong. Anh xem lại rồi sang thẻ Biên bản.' : 'Xong, nhưng không nghe được lời nói nào. Anh kiểm tra âm thanh ở thẻ Âm thanh.';
    bar.style.width = Tr.stop ? bar.style.width : '100%';
    if (!Tr.stop) toast('Đã chuyển xong thành chữ.');
  } catch (e) {
    const msg = String(e.message || e);
    info.textContent = /fetch|network|Failed to load|NetworkError/i.test(msg)
      ? 'Không tải được bộ nhận dạng. Lần đầu cần có mạng (wifi hoặc 4G), các lần sau thì không.'
      : 'Bộ nhận dạng gặp lỗi: ' + msg + '. Thử chọn bản "Nhanh" trong Cài đặt hoặc tắt card đồ họa.';
    await DB.put('meetings', m);
  } finally {
    Tr.busy = false; loadUI = null; $('#trText').readOnly = false; updateTrButton(); renderListSoon();
  }
}
function renderListSoon() { if ($('#vHome').classList.contains('on')) renderList(); }
$('#btnTr').onclick = transcribe;
$('#btnTrStop').onclick = () => { Tr.stop = true; $('#trInfo').textContent = 'Đang dừng sau đoạn hiện tại…'; };
$('#btnCopyTr').onclick = () => copy($('#trText').value, 'Đã sao chép bản chữ.');
$('#btnDlTr').onclick = () => { if (curMeeting) download(new Blob(['﻿' + $('#trText').value], { type: 'text/plain;charset=utf-8' }), fileBase(curMeeting) + '_ban-chu.txt'); };

async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast(ok); } catch (e2) { toast('Không sao chép được. Hãy chọn chữ rồi sao chép tay.'); } t.remove(); }
}

// ---------------- Biên bản ----------------
const BB_FIELDS = ['capTren', 'coQuan', 'so', 'diaDanh', 'ngay', 'batDau', 'ketThuc', 'diaDiem', 'tenHN', 'thanhPhan', 'chuTri', 'thuKy', 'noiDung', 'ketLuan', 'bieuQuyet', 'nguoiGhi', 'nguoiChuTri'];
function fillBB(m) {
  const d = settings.d || {};
  const bb = m.bb || {
    capTren: d.capTren || '', coQuan: d.coQuan || '', so: '', diaDanh: d.diaDanh || '', ngay: localISO(m.start),
    batDau: m.segs.some((s) => s.src === 'rec') ? gioPhut(m.start) : '', ketThuc: m.end && m.segs.some((s) => s.src === 'rec') ? gioPhut(m.end) : '',
    diaDiem: d.diaDiem || '', tenHN: m.title || '', thanhPhan: '', chuTri: '', thuKy: d.thuKy || '', noiDung: '', ketLuan: '', bieuQuyet: '', nguoiGhi: d.nguoiGhi || '', nguoiChuTri: '',
  };
  m.bb = bb;
  for (const k of BB_FIELDS) { const el = $('#b_' + k); if (el) el.value = bb[k] || ''; }
}
for (const k of BB_FIELDS) {
  const el = $('#b_' + k); if (!el) continue;
  el.addEventListener('input', () => { if (!curMeeting) return; curMeeting.bb[k] = el.value; clearTimeout(saveT); saveT = setTimeout(() => DB.put('meetings', curMeeting), 600); });
}
function bbData() {
  const b = Object.assign({}, curMeeting.bb);
  if (b.ngay) { const [y, mo, d] = b.ngay.split('-'); Object.assign(b, { ngayD: d, ngayM: mo, ngayY: y, ngayFull: `${d}/${mo}/${y}` }); }
  return b;
}
$('#btnFill').onclick = () => {
  const m = curMeeting; if (!m) return;
  const tx = ($('#trText').value || '').trim();
  if (!tx) { toast('Chưa có bản chữ. Sang thẻ "Bản chữ" để chuyển trước.'); return; }
  const el = $('#b_noiDung');
  if (el.value.trim() && !confirm('Phần Nội dung đã có chữ. Thay bằng bản chữ?')) return;
  // Bỏ mốc giờ; dòng đánh dấu của thư ký thành đoạn riêng.
  const body = tx.split('\n').map((l) => l.replace(/^\[\d{2}:\d{2}:\d{2}\]\s*/, '').replace(/^>>>\s*/, '')).filter((l) => l.trim()).join('\n');
  el.value = body; m.bb.noiDung = body; DB.put('meetings', m);
  toast('Đã đưa bản chữ vào. Anh lược bớt, sắp lại theo từng nội dung.');
};
$('#btnAsk').onclick = () => {
  const m = curMeeting; if (!m) return;
  const tx = ($('#trText').value || '').trim();
  if (!tx) { toast('Chưa có bản chữ để nhờ chỉnh lý.'); return; }
  if (!confirm('Lời nhờ sẽ chứa toàn bộ bản chữ cuộc họp. Khi anh dán vào Claude, nội dung này được gửi đi. Chỉ làm với cuộc họp không có nội dung mật. Sao chép?')) return;
  const b = m.bb || {};
  const prompt = `Chỉnh lý bản chữ ghi âm dưới đây thành phần "III- NỘI DUNG" và "IV- KẾT LUẬN CỦA CHỦ TRÌ" của biên bản ${b.tenHN || 'cuộc họp'}, theo văn phong văn bản Đảng.
Yêu cầu:
- Ghi đúng những gì đã diễn ra. Không thêm, bớt ý kiến; không tự ghi số người dự, kết quả biểu quyết, số liệu, tên người nếu bản chữ không có.
- Nhóm theo từng nội dung; mỗi ý kiến ghi "Đồng chí … phát biểu: …". Chỗ không rõ ai nói hoặc nghe không rõ thì để "…".
- Bản chữ do máy nhận dạng, có thể sai chính tả, tên riêng, số liệu: sửa lỗi chính tả rõ ràng, còn chỗ nghi ngờ thì để nguyên và liệt kê ở cuối mục "Cần nghe lại" kèm mốc thời gian.
- Dòng bắt đầu bằng ">>>" là ghi chú của thư ký tại thời điểm đó.

BẢN CHỮ:
${tx}`;
  copy(prompt, 'Đã sao chép. Mở Claude, dán vào và gửi.');
};
$('#btnDocx').onclick = () => {
  const m = curMeeting; if (!m) return;
  try { download(window.BienBanDocx.build(bbData()), fileBase(m) + '_bien-ban.docx'); toast('Đã tạo tệp Word.'); }
  catch (e) { alert('Không tạo được tệp Word: ' + e.message); }
};
function bbPlain() {
  const b = bbData(); const v = (x) => (x && String(x).trim()) || '…';
  return [`${v(b.capTren)}\n${v(b.coQuan)}\n*\nSố ${b.so || '    '}-BB/ĐU`, 'ĐẢNG CỘNG SẢN VIỆT NAM', `${v(b.diaDanh)}, ngày ${b.ngayD || '…'} tháng ${b.ngayM || '…'} năm ${b.ngayY || '…'}`, '', 'BIÊN BẢN', v(b.tenHN), '-----',
    'I- THỜI GIAN, ĐỊA ĐIỂM', `Thời gian: bắt đầu ${v(b.batDau)}, ngày ${v(b.ngayFull)}.`, `Địa điểm: ${v(b.diaDiem)}.`,
    'II- THÀNH PHẦN', v(b.thanhPhan), `Chủ trì: ${v(b.chuTri)}.`, `Thư ký: ${v(b.thuKy)}.`,
    'III- NỘI DUNG', v(b.noiDung), 'IV- KẾT LUẬN CỦA CHỦ TRÌ', v(b.ketLuan), ...(b.bieuQuyet && b.bieuQuyet.trim() ? ['V- BIỂU QUYẾT', b.bieuQuyet.trim()] : []),
    `Hội nghị kết thúc lúc ${v(b.ketThuc)} cùng ngày./.`, '', `NGƯỜI GHI BIÊN BẢN\t\tCHỦ TRÌ HỘI NGHỊ\n${v(b.nguoiGhi)}\t\t${v(b.nguoiChuTri)}`].join('\n');
}
$('#btnCopyBB').onclick = () => { if (curMeeting) copy(bbPlain(), 'Đã sao chép biên bản.'); };
$('#btnPrint').onclick = () => {
  if (!curMeeting) return;
  const b = bbData(); const v = (x) => (x && String(x).trim()) ? esc(x).replace(/\n/g, '<br>') : '<span class="red">…</span>';
  const ps = (x) => (x && x.trim()) ? x.split('\n').filter((l) => l.trim()).map((l) => `<p class="p">${esc(l.trim())}</p>`).join('') : '<p class="p"><span class="red">…</span></p>';
  $('#print').innerHTML = `<table><tr><td style="width:48%">${v(b.capTren)}<br><b>${v(b.coQuan)}</b><br>*<br>Số ${esc(b.so || '    ')}-BB/ĐU</td>
    <td><b style="border-bottom:1px solid #000">ĐẢNG CỘNG SẢN VIỆT NAM</b><br><br><i>${v(b.diaDanh)}, ngày ${esc(b.ngayD || '…')} tháng ${esc(b.ngayM || '…')} năm ${esc(b.ngayY || '…')}</i></td></tr></table>
    <p class="c b" style="margin-top:18pt;font-size:15pt">BIÊN BẢN</p><p class="c b">${v(b.tenHN)}</p><p class="c">-----</p>
    <p class="p b">I- THỜI GIAN, ĐỊA ĐIỂM</p><p class="p">Thời gian: bắt đầu ${v(b.batDau)}, ngày ${v(b.ngayFull)}.</p><p class="p">Địa điểm: ${v(b.diaDiem)}.</p>
    <p class="p b">II- THÀNH PHẦN</p>${ps(b.thanhPhan)}<p class="p">Chủ trì: ${v(b.chuTri)}.</p><p class="p">Thư ký: ${v(b.thuKy)}.</p>
    <p class="p b">III- NỘI DUNG</p>${ps(b.noiDung)}<p class="p b">IV- KẾT LUẬN CỦA CHỦ TRÌ</p>${ps(b.ketLuan)}
    ${b.bieuQuyet && b.bieuQuyet.trim() ? `<p class="p b">V- BIỂU QUYẾT</p>${ps(b.bieuQuyet)}` : ''}
    <p class="p">Hội nghị kết thúc lúc ${v(b.ketThuc)} cùng ngày./.</p>
    <table style="margin-top:12pt"><tr><td><b>NGƯỜI GHI BIÊN BẢN</b><br><br><br><br><br><b>${v(b.nguoiGhi)}</b></td><td><b>CHỦ TRÌ HỘI NGHỊ</b><br><br><br><br><br><b>${v(b.nguoiChuTri)}</b></td></tr></table>`;
  window.print();
};

// ---------------- Trang cài đặt ----------------
const DEF_FIELDS = ['capTren', 'coQuan', 'diaDanh', 'diaDiem', 'thuKy', 'nguoiGhi'];
function renderSettings() {
  $$('input[name=model]').forEach((r) => { r.checked = r.value === settings.model; });
  $('#optGpu').checked = !!settings.gpu; $('#gpuRow').hidden = !navigator.gpu;
  $('#optAuto').checked = !!settings.auto; $('#optLive').checked = !!settings.live;
  for (const k of DEF_FIELDS) $('#d_' + k).value = (settings.d || {})[k] || '';
  storageInfo();
}
$$('input[name=model]').forEach((r) => { r.onchange = () => { settings.model = r.value; saveSettings(); }; });
$('#optGpu').onchange = (e) => { settings.gpu = e.target.checked; saveSettings(); };
$('#optAuto').onchange = (e) => { settings.auto = e.target.checked; saveSettings(); };
$('#optLive').onchange = (e) => { settings.live = e.target.checked; saveSettings(); };
for (const k of DEF_FIELDS) $('#d_' + k).addEventListener('input', (e) => { settings.d = settings.d || {}; settings.d[k] = e.target.value; saveSettings(); });
async function storageInfo() {
  const el = $('#stoInfo');
  try {
    const ms = await DB.all('meetings');
    let t = `${ms.length} cuộc họp.`;
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      t += ` Đang dùng ${(e.usage / 1048576).toFixed(0)} MB, còn trống khoảng ${((e.quota - e.usage) / 1073741824).toFixed(1)} GB.`;
    }
    if (navigator.storage && navigator.storage.persisted) t += (await navigator.storage.persisted()) ? ' Dữ liệu được giữ cố định.' : ' Trình duyệt có thể dọn dữ liệu khi máy đầy bộ nhớ, nên tải biên bản và âm thanh về lưu.';
    t += ' Mỗi giờ ghi khoảng 20 MB.';
    el.textContent = t;
  } catch (e) { el.textContent = 'Không đọc được thông tin bộ nhớ.'; }
}
$('#btnPreload').onclick = async () => {
  const b = $('#btnPreload'), info = $('#preInfo'); b.disabled = true;
  loadUI = (t) => { info.textContent = t; };
  try { await call({ type: 'load', model: settings.model, gpu: useGpu() }); info.textContent = 'Đã tải xong. Từ giờ chuyển chữ không cần mạng.'; }
  catch (e) { info.textContent = 'Không tải được: ' + e.message + '. Kiểm tra mạng rồi thử lại.'; }
  finally { b.disabled = false; loadUI = null; }
};

// ---------------- Cài lên màn hình chính, chạy không cần mạng ----------------
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#btnInstall').hidden = false; });
$('#btnInstall').onclick = async () => { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* bỏ qua */ } installEvt = null; $('#btnInstall').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Lưu ý theo từng loại máy
(function tip() {
  const el = $('#devTip');
  if (isIOS) { el.hidden = false; el.innerHTML = '<b>iPhone:</b> trong lúc ghi, để màn hình sáng (ứng dụng tự giữ), không khóa máy hay chuyển ứng dụng. Cần khóa máy thì dùng ứng dụng Ghi âm có sẵn rồi nhập tệp vào đây.'; }
  else if (isAndroid) { el.hidden = false; el.innerHTML = '<b>Android:</b> thường ghi tiếp khi tắt màn hình. Nên thử một lần trước buổi họp quan trọng. <a href="#" id="tipMore">Xem thêm</a>'; }
  const a = $('#tipMore'); if (a) a.onclick = (e) => { e.preventDefault(); show('vSet'); $('#help').scrollIntoView(); };
})();

// ---------------- Khởi động ----------------
DB.open().then(async () => {
  // Lần ghi trước bị ngắt (đóng trình duyệt, hết pin): giữ lại phần đã lưu
  const ms = await DB.all('meetings');
  for (const m of ms) if (m.status === 'rec') {
    const ch = await DB.chunks(m.id); const has = new Set(ch.map((c) => c.seg));
    m.segs = m.segs.filter((s) => has.has(s.n)); await DB.put('meetings', m);
  }
  renderList();
}).catch(() => { $('#mList').innerHTML = '<div class="empty">Trình duyệt chặn lưu dữ liệu (có thể đang ở chế độ ẩn danh). Hãy mở ở cửa sổ thường.</div>'; });
})();
