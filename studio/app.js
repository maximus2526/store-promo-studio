// Store Promo Studio — single-page UI (vanilla JS, no build step).
// Talks to src/studio/server.js; every heavy action is a CLI job in the queue.

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const fmtSize = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);
const fmtSecs = (s) => (s == null ? '—' : s < 60 ? `${s.toFixed(1)} с` : `${Math.floor(s / 60)} хв ${Math.round(s % 60)} с`);
const meter = (used, total, label) => {
  const k = total ? Math.min(1, used / total) : 0;
  return `<div class="meter ${k > 0.9 ? 'hot' : k > 0.75 ? 'warm' : ''}"><div class="row"><span class="grow">${label}</span><span class="hint">${fmtSize(used)} / ${fmtSize(total)}</span></div><div class="bar"><i style="width:${(k * 100).toFixed(1)}%"></i></div></div>`;
};
// views register teardown (EventSources, timers) here; the router runs them on navigation
let cleanups = [];
const onLeave = (fn) => cleanups.push(fn);
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);

const OFFLINE = 'Студія не відповідає: сервер зупинено. Запустіть node cli.js studio — сторінка підхопиться сама.';
function setOffline(off) {
  const el = document.getElementById('offline');
  if (el) el.hidden = !off;
  document.body.classList.toggle('is-offline', off);
}
async function api(method, url, body) {
  let r;
  try {
    r = await fetch(`/api${url}`, { method, headers: { 'content-type': 'application/json', 'x-studio': '1' }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    setOffline(true); // network error: the server is not running
    heartbeat?.onerror?.();
    throw new Error(OFFLINE);
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
  return d;
}
function toast(msg, err = false) {
  const el = document.createElement('div');
  if (err) el.className = 'err';
  el.textContent = msg;
  document.getElementById('toast').appendChild(el);
  setTimeout(() => el.remove(), err ? 7000 : 3500);
}
const guard = (fn) => async (...a) => {
  try {
    return await fn(...a);
  } catch (e) {
    if (e.message !== OFFLINE) toast(e.message, true);
  }
};

let CAT = null;
async function catalog() {
  return (CAT ||= await api('GET', '/catalog'));
}

// ── jobs ────────────────────────────────────────────────────────────────
const LABELS = { capture: 'Захоплення сайту', prepare: 'Підготовка', audio: 'Звук', video: 'Відео', mux: 'Зведення', all: 'Повний рендер', stills: 'Кадри', social: 'Соцкіт', publish: 'Публікація', generate: 'AI-генерація', presets: 'Пресети', promo: 'Промо-картинки', variants: 'A/B-варіанти', export: 'Експорт GIF/WebM/постер' };
const watchers = new Map();
async function runJob(project, command, args = [], extra = {}) {
  const job = await api('POST', '/jobs', { project, command, args, label: `${LABELS[command] || command} · ${project || ''}`, ...extra });
  toast(`У черзі: ${job.label}`);
  return job;
}
function jobHtml(j) {
  const pct = j.progress ? Math.round((j.progress.done / j.progress.total) * 100) : j.status === 'done' ? 100 : 0;
  const prog = j.progress ? ` · ${j.progress.done}/${j.progress.total} кадрів · ${j.progress.fps} fps` : '';
  return `<div class="job" data-job="${j.id}" ${['queued', 'running'].includes(j.status) ? 'data-live="1"' : ''}>
    <div class="row"><b>${esc(j.label)}</b><span class="st-${j.status}">${esc(j.status)}</span><span class="hint">${fmtDate(j.startedAt)}${prog}</span>
      <span class="grow"></span>
      ${['queued', 'running'].includes(j.status) ? `<button class="btn small danger" data-stop="${j.id}">⏹ Стоп</button>` : ''}
      <button class="btn small" data-log="${j.id}">Лог</button></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <pre hidden>${esc((j.lines || []).slice(-200).join('\n'))}</pre></div>`;
}
function bindJobs(root, onDone) {
  root.querySelectorAll('[data-stop]').forEach((b) => (b.onclick = guard(async () => api('POST', `/jobs/${b.dataset.stop}/stop`))));
  root.querySelectorAll('[data-log]').forEach((b) => (b.onclick = () => {
    const pre = b.closest('.job').querySelector('pre');
    pre.hidden = !pre.hidden;
    pre.scrollTop = 1e9;
  }));
  // finished jobs need no stream (and their first status event would re-fire onDone)
  root.querySelectorAll('[data-job]').forEach((el) => el.dataset.live && watch(el.dataset.job, el, onDone));
}
function watch(id, el, onDone) {
  if (watchers.has(id)) watchers.get(id).close();
  const es = new EventSource(`/api/jobs/${id}/events`);
  watchers.set(id, es);
  let seenLive = false;
  es.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    if (!document.body.contains(el)) return es.close();
    const j = ev.job;
    if (['queued', 'running'].includes(j.status)) seenLive = true;
    if (ev.type === 'line') {
      const pre = el.querySelector('pre');
      pre.textContent += `${pre.textContent ? '\n' : ''}${ev.data}`;
      pre.scrollTop = 1e9;
    } else {
      const open = !el.querySelector('pre').hidden;
      el.outerHTML = jobHtml(j);
      const fresh = document.querySelector(`[data-job="${id}"]`);
      if (open) fresh.querySelector('pre').hidden = false;
      fresh.querySelectorAll('[data-stop]').forEach((b) => (b.onclick = guard(async () => api('POST', `/jobs/${b.dataset.stop}/stop`))));
      fresh.querySelectorAll('[data-log]').forEach((b) => (b.onclick = () => (fresh.querySelector('pre').hidden = !fresh.querySelector('pre').hidden)));
      el = fresh;
      if (['done', 'failed', 'stopped'].includes(j.status)) {
        es.close();
        watchers.delete(id);
        if (j.status === 'done' && seenLive) onDone?.(j);
      }
    }
  };
}
// global queue badge + server heartbeat. A refused connection makes the browser give
// up on the EventSource, so while offline we probe the API and reconnect ourselves.
let heartbeat = null;
let probe = null;
const updateBadge = async () => {
  const jobs = await api('GET', '/jobs').catch(() => []);
  const n = jobs.filter((j) => ['queued', 'running'].includes(j.status)).length;
  document.getElementById('queue-badge').textContent = n || '';
};
function connectHeartbeat() {
  heartbeat?.close();
  heartbeat = new EventSource('/api/events');
  heartbeat.onmessage = updateBadge;
  heartbeat.onerror = () => {
    setOffline(true); // a blip recovers on the first probe, 3 s later
    probe ||= setInterval(async () => {
      const ok = await fetch('/api/jobs', { cache: 'no-store' }).then((r) => r.ok, () => false);
      if (!ok) return;
      clearInterval(probe);
      probe = null;
      setOffline(false);
      CAT = null;
      connectHeartbeat();
      startComfyChip();
      route();
    }, 3000);
  };
}
connectHeartbeat();

// ── small widgets ───────────────────────────────────────────────────────
const swatch = (s) => (s ? `<span class="sw"><i style="background:${esc(s.accent)}"></i><i style="background:${esc(s.accent2)}"></i><i style="background:${esc(s.ink)}"></i></span>` : '');
function picker(items, value, { swatches = false } = {}) {
  return `<div class="pick">${items
    .map(([k, v]) => `<button type="button" data-v="${esc(k)}" class="${k === value ? 'on' : ''}">
      ${swatches && v.accent ? `<div class="chip" style="background:${esc(v.ink)}"><i style="left:8px;background:${esc(v.accent)}"></i><i style="left:28px;background:${esc(v.accent2)}"></i></div>` : ''}
      <b>${esc(v.label || k)}</b><small>${esc(v.desc || '')}${v.bpm ? ` · ${v.bpm} BPM` : ''}</small></button>`)
    .join('')}</div>`;
}
function bindPicker(el, onPick) {
  el.querySelectorAll('.pick button').forEach((b) => (b.onclick = () => {
    el.querySelectorAll('.pick button').forEach((x) => x.classList.toggle('on', x === b));
    onPick(b.dataset.v);
  }));
}
function modal(html, bind) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal">${html}</div>`;
  bg.onclick = (e) => e.target === bg && bg.remove();
  document.body.appendChild(bg);
  bind?.(bg.firstChild, () => bg.remove());
  return bg;
}

// ── views ───────────────────────────────────────────────────────────────
async function viewProjects() {
  const list = await api('GET', '/projects');
  app.innerHTML = `<div class="row"><div class="grow"><h1>Проєкти</h1><p class="sub">Промо-ролики з промпту й адрес магазинів. Усе рендериться локально.</p></div>
    <button class="btn primary" id="new">+ Новий проєкт</button></div>
    <div class="grid g4">${list
      .map((p) => p.error
        ? `<div class="card"><b>${esc(p.file)}</b><div class="meta"><span class="pill bad">помилка</span> ${esc(p.error)}</div></div>`
        : `<a class="card click" href="#/p/${esc(p.name)}" style="text-decoration:none">
          <div class="row"><b class="grow">${esc(p.name)}</b>${swatch(p.look)}</div>
          <div class="meta">${esc(p.title || p.sites?.[0] || '')}</div>
          <div style="margin-top:8px"><span class="pill">${esc(p.mode)}</span><span class="pill">${esc(p.format)}</span>${p.template ? `<span class="pill">${esc(p.template)}</span>` : ''}
          <span class="pill ${p.captured ? 'ok' : 'warn'}">${p.captured || p.mode === 'media' ? 'готово до рендеру' : 'не захоплено'}</span>
          ${p.outputs.length ? `<span class="pill ok">відео ${p.outputs.length}</span>` : ''}</div>
          <div class="meta" style="margin-top:6px">${esc(p.look ? `${p.look.preset} · ${p.look.style} · ${p.look.music} · ${p.look.motion}` : '')}</div>
        </a>`)
      .join('') || '<div class="empty">Проєктів ще немає</div>'}</div>`;
  document.getElementById('new').onclick = () => newProjectModal();
}

async function newProjectModal(preset = {}) {
  const C = await catalog();
  modal(`<h2>Новий проєкт</h2>
    <label class="f"><span>Промпт з адресою магазину (1-й URL — основний, решта — додаткові вкладки)</span>
      <textarea id="np-prompt" placeholder="Зроби промо магазину https://…">${esc(preset.prompt || '')}</textarea></label>
    <div class="grid g3">
      <label class="f"><span>Режим</span><select id="np-mode">${['store', 'product', 'media'].map((m) => `<option ${m === (preset.mode || 'store') ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="f"><span>Формат</span><select id="np-format">${[['landscape', '16:9'], ['reels', '9:16 Reels'], ['portrait', '4:5 стрічка'], ['square', '1:1 квадрат']].map(([v, l]) => `<option value="${v}" ${preset.format === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>Назва (необов'язково)</span><input type="text" id="np-name" /></label>
    </div>
    <label class="f" id="np-pu" hidden><span>URL товару (для режиму product)</span><input type="url" id="np-product" /></label>
    <div class="grid g2">
      <label class="f"><span>Шаблон</span><select id="np-template"><option value="">— без шаблону —</option>${C.templates.map((t) => `<option value="${esc(t.name)}" ${t.name === preset.template ? 'selected' : ''}>${esc(t.label)} (${esc(t.mode)})</option>`).join('')}</select></label>
      <label class="f"><span>Набір вигляду</span><select id="np-look"><option value="">— з шаблону / за замовчуванням —</option>${Object.entries(C.bundles).map(([k, v]) => `<option value="${esc(k)}">${esc(v.label)}</option>`).join('')}</select></label>
    </div>
    <p class="hint">Для режиму media спершу імпортуйте фото/кліпи командою <code>node cli.js import</code> або згенеруйте їх у вкладці «Асети».</p>
    <div class="row"><span class="grow"></span><button class="btn" data-close>Скасувати</button><button class="btn primary" id="np-go">Створити</button></div>`,
  (m, close) => {
    const mode = m.querySelector('#np-mode');
    const sync = () => (m.querySelector('#np-pu').hidden = mode.value !== 'product');
    mode.onchange = sync;
    sync();
    m.querySelector('[data-close]').onclick = close;
    m.querySelector('#np-go').onclick = guard(async () => {
      const body = {
        prompt: m.querySelector('#np-prompt').value, mode: mode.value, format: m.querySelector('#np-format').value,
        name: m.querySelector('#np-name').value || undefined, productUrl: m.querySelector('#np-product').value || undefined,
        template: m.querySelector('#np-template').value || undefined, preset: m.querySelector('#np-look').value || undefined,
        title: m.querySelector('#np-name').value || undefined,
      };
      const r = await api('POST', '/projects', body);
      close();
      toast(`Створено ${r.file}`);
      location.hash = `#/p/${r.name}/render`;
    });
  });
}

async function viewTemplates() {
  const C = await catalog();
  app.innerHTML = `<h1>Бібліотека шаблонів</h1><p class="sub">Готові рецепти: режим, формат, вигляд і тексти (українською та англійською). Тексти підставляють назву бренду, товару й ціну з сайту.</p>
    <div class="grid g4">${C.templates
      .map((t) => `<div class="card"><b>${esc(t.label)}</b><div class="meta">${esc(t.desc)}</div>
        <div style="margin:8px 0"><span class="pill">${esc(t.mode)}</span><span class="pill">${esc(t.format)}</span><span class="pill">${esc(t.preset)}</span></div>
        <button class="btn small" data-tpl="${esc(t.name)}" data-mode="${esc(t.mode)}" data-format="${esc(t.format)}">Створити з шаблону</button></div>`)
      .join('')}</div>`;
  app.querySelectorAll('[data-tpl]').forEach((b) => (b.onclick = () => newProjectModal({ template: b.dataset.tpl, mode: b.dataset.mode, format: b.dataset.format })));
}

async function viewCatalog() {
  const C = await catalog();
  const sec = (title, table, opt) => `<div class="card"><h2>${title}</h2>${picker(Object.entries(table), null, opt)}</div>`;
  app.innerHTML = `<h1>Каталог</h1><p class="sub">Усе, з чого складається вигляд ролика, та підключені провайдери.</p>
    <div class="grid">${sec('Стилі', C.styles, { swatches: true })}${sec('Набори під ніші', C.bundles)}${sec('Музика', C.music)}${sec('Рух', C.motion)}${sec('Переходи', C.transitions)}${sec('Анімація тексту', C.textFx)}${sec('Якість', C.quality)}
    <div class="card"><h2>AI-генерація</h2><table class="t"><tr><th>Провайдер</th><th>Що</th><th>Модель</th><th>Стан</th></tr>${C.generate.map((p) => `<tr><td><b>${esc(p.name)}</b><div class="hint">${esc(p.label)}</div></td><td>${esc(p.kinds.join(' + '))}</td><td class="hint">${esc(p.model)}</td><td><span class="pill ${p.ready ? 'ok' : 'warn'}">${esc(p.note)}</span></td></tr>`).join('')}</table></div>
    <div class="card"><h2>LLM-режисер</h2>${(C.director || []).length ? `<table class="t">${C.director.map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="hint">${esc(p.label || '')}</span></td><td class="hint">${esc(p.model || '')}</td><td><span class="pill ${p.ready ? 'ok' : 'warn'}">${p.ready ? 'готовий' : esc(p.note || 'потрібен ключ')}</span></td></tr>`).join('')}</table>` : '<p class="hint">Модуль режисера ще не підключений.</p>'}</div></div>`;
}

async function viewQueue() {
  const jobs = await api('GET', '/jobs');
  app.innerHTML = `<h1>Черга</h1><p class="sub">Задачі виконуються по одній. Стоп зупиняє процес разом із браузером і ffmpeg.</p><div id="jobs">${jobs.map(jobHtml).join('') || '<div class="empty">Порожньо</div>'}</div>`;
  bindJobs(app);
}

// ── project ─────────────────────────────────────────────────────────────
const TABS = [['overview', 'Огляд'], ['look', 'Вигляд'], ['director', 'Режисер'], ['copy', 'Тексти'], ['assets', 'Асети'], ['render', 'Рендер'], ['publish', 'Публікація']];

async function viewProject(name, tab = 'overview') {
  const [p, C] = await Promise.all([api('GET', `/projects/${name}`), catalog()]);
  const reload = () => viewProject(name, tab);
  app.innerHTML = `<div class="row"><div class="grow"><h1>${esc(p.name)} ${swatch(p.look?.style)}</h1>
      <div class="sub">${esc(p.title || p.sites?.[0] || '')} · <span class="pill">${esc(p.mode)}</span><span class="pill">${esc(p.format)}</span>${p.template ? `<span class="pill">${esc(p.template)}</span>` : ''} <span class="hint">${esc(p.file)}</span></div></div></div>
    <div class="tabs">${TABS.map(([k, l]) => `<a href="#/p/${esc(name)}/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>
    <div id="tab"></div>`;
  const el = document.getElementById('tab');
  const render = { overview: tabOverview, look: tabLook, director: tabDirector, copy: tabCopy, assets: tabAssets, render: tabRender, publish: tabPublish }[tab] || tabOverview;
  await render(el, p, C, reload);
}

function tabOverview(el, p, C, reload) {
  const v = p.outputs[0];
  const bk = p.layout?.brandKit;
  el.innerHTML = `<div class="split">
    <div>${v ? `<video class="player" src="/${esc(v.file)}" controls></video><p class="hint">${esc(v.file)} · ${fmtSize(v.size)} · ${fmtDate(v.mtime)}</p>` : `<div class="card empty">Відео ще немає. Перейдіть у «Рендер».</div>`}</div>
    <div class="grid">
      <div class="card"><h3>Промпт</h3><p>${esc(p.raw.prompt || p.resolved.prompt)}</p>
        <h3>Сайти</h3>${(p.sites || []).map((s, i) => `<div>${i ? 'вкладка' : 'основний'}: <a href="${esc(s)}" target="_blank" rel="noopener">${esc(s)}</a></div>`).join('') || '<div class="hint">—</div>'}</div>
      <div class="card"><h3>Вигляд</h3>${p.look?.style ? `<div>${esc(p.look.bundle)} · стиль <b>${esc(p.look.style.name)}</b> ${swatch(p.look.style)} · музика <b>${esc(p.look.music?.name)}</b> ${esc(p.look.music?.bpm)} BPM · рух <b>${esc(p.look.motion?.name)}</b> · перехід <b>${esc(p.look.transition?.name)}</b> · текст <b>${esc(p.look.textFx?.name)}</b></div>` : `<div class="hint">${esc(p.look?.error || '')}</div>`}</div>
      ${bk ? `<div class="card brand-kit"><h3>Брендкіт сайту</h3>${brandKitHtml(bk, p)}</div>` : ''}
      <div class="card"><h3>Швидкі дії</h3><div class="row">
        ${p.mode !== 'media' ? `<button class="btn" id="q-cap">${p.captured ? 'Перезахопити сайт' : 'Захопити сайт'}</button>` : ''}
        <button class="btn" id="q-draft">Чернетка (draft)</button><button class="btn primary" id="q-final">Фінальний рендер</button></div></div>
    </div></div>`;
  el.querySelector('#q-cap')?.addEventListener('click', guard(() => runJob(p.name, 'capture', p.captured ? ['--recapture'] : [])));
  el.querySelector('#q-draft').onclick = guard(() => runJob(p.name, 'all', ['--quality', 'draft']));
  el.querySelector('#q-final').onclick = guard(() => runJob(p.name, 'all', ['--quality', 'final']));
}

function brandKitHtml(bk, p) {
  const c = bk.colors || {};
  const colors = [...new Set([c.primary, c.secondary, c.button, c.header, c.link, c.heading, c.bodyBg, c.bodyText, bk.themeColor].filter(Boolean))].slice(0, 8);
  const logo = bk.logo ? `<img src="/work/${esc(p.name)}/site0/${esc(bk.logo)}" alt="logo" />` : '<span class="hint">логотип не знайдено</span>';
  const f = bk.fonts || {};
  const fonts = [f.heading && `заголовки: ${f.heading}`, f.body && `текст: ${f.body}`, f.display && `у відео: ${f.display}/${f.sans}`].filter(Boolean).join(' · ');
  return `<div class="row">${logo}<span class="sw">${colors.map((x) => `<i title="${esc(x)}" style="background:${esc(x)}"></i>`).join('')}</span></div>
    <div class="hint" style="margin-top:6px">${esc(fonts)}</div>`;
}

function previewUrl(p, look = {}) {
  const q = new URLSearchParams({ project: p.name, play: '' });
  for (const [k, v] of Object.entries(look)) if (v && typeof v === 'string') q.set(k, v);
  if (look.reels) q.set('reels', JSON.stringify(look.reels));
  return `/src/scenes/index.html?${q}`;
}

async function tabLook(el, p, C, reload) {
  const raw = p.raw;
  const draft = { template: raw.template || '', preset: raw.preset || '', style: typeof raw.style === 'string' ? raw.style : '', music: typeof raw.music === 'string' ? raw.music : '', motion: typeof raw.motion === 'string' ? raw.motion : '', transition: raw.transition || '', textFx: raw.textFx || '', quality: typeof raw.quality === 'string' ? raw.quality : '' };
  const touched = new Set();
  const rr = raw.reels && typeof raw.reels === 'object' ? raw.reels : {};
  const txt = (x) => (typeof x === 'string' ? x : x?.text || '');
  draft.rl = { progress: rr.progress === false ? 'off' : rr.progress || '', hook: txt(rr.hook), handle: rr.handle || '', cta: txt(rr.cta), price: txt(rr.price), style: rr.cta?.style || 'pill' };
  const canPreview = p.prepared && (p.captured || p.mode === 'media');
  el.innerHTML = `<div class="split">
    <div><div class="preview ${esc(p.format)}">${canPreview ? `<iframe id="pv" src="${previewUrl(p, draft)}"></iframe>` : p.captured || p.mode === 'media' ? '<div class="empty">Прев’ю ще не підготовлене<br><br><button class="btn" id="pv-prep">Підготувати прев’ю</button></div>' : '<div class="empty">Прев’ю з’явиться після захоплення сайту</div>'}</div>
      <p class="hint">Живе прев’ю відтворює ролик у браузері; вибір нижче одразу підставляється в прев’ю. Музику тут не чути — для семплів натисніть «Музика».</p>
      <div class="row"><button class="btn primary" id="save">Зберегти вигляд</button><button class="btn" id="sheet">Лист стилів (рендер)</button><button class="btn" id="listen">Семпли музики</button></div></div>
    <div class="grid">
      <div class="card"><h3>Шаблон</h3><select id="tpl"><option value="">— без шаблону —</option>${C.templates.filter((t) => t.mode === p.mode).map((t) => `<option value="${esc(t.name)}" ${t.name === draft.template ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></div>
      <div class="card"><h3>Набір під нішу</h3><div id="pk-preset">${picker(Object.entries(C.bundles), draft.preset)}</div></div>
    </div></div>
    <div class="grid" style="margin-top:14px">
      <div class="card"><h3>Стиль</h3><div id="pk-style">${picker(Object.entries(C.styles), draft.style, { swatches: true })}</div></div>
      <div class="grid g2"><div class="card"><h3>Музика</h3><div id="pk-music">${picker(Object.entries(C.music), draft.music)}</div></div>
        <div class="card"><h3>Рух</h3><div id="pk-motion">${picker(Object.entries(C.motion), draft.motion)}</div></div></div>
      <div class="grid g2"><div class="card"><h3>Переходи</h3><div id="pk-transition">${picker(Object.entries(C.transitions), draft.transition)}</div></div>
        <div class="card"><h3>Анімація тексту</h3><div id="pk-textFx">${picker(Object.entries(C.textFx), draft.textFx)}</div></div></div>
      <div class="card"><h3>Reels: накладки</h3><div class="grid g2">
        <label class="f"><span>Прогрес</span><select id="rl-progress">${[['', 'за шаблоном'], ['top', 'зверху'], ['bottom', 'знизу'], ['segments', 'сегменти'], ['off', 'вимк.']].map(([v, l]) => `<option value="${v}" ${v === draft.rl.progress ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f"><span>Стікер CTA</span><select id="rl-style">${['pill', 'arrow', 'bag'].map((v) => `<option ${v === draft.rl.style ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="f"><span>Хук (перші секунди)</span><input id="rl-hook" value="${esc(draft.rl.hook)}"></label>
        <label class="f"><span>@handle</span><input id="rl-handle" value="${esc(draft.rl.handle)}"></label>
        <label class="f"><span>Цінник-стікер</span><input id="rl-price" value="${esc(draft.rl.price)}" placeholder="$49"></label>
        <label class="f"><span>Текст CTA</span><input id="rl-cta" value="${esc(draft.rl.cta)}" placeholder="Link in bio"></label></div>
        <div class="row"><label><input type="checkbox" id="rl-safe"> безпечні зони (лише прев’ю)</label><button class="btn small" id="rl-save">Зберегти накладки</button></div></div>
      <div class="card"><h3>Якість рендеру</h3><div id="pk-quality">${picker(Object.entries(C.quality), draft.quality)}</div></div>
    </div>`;
  el.querySelector('#pv-prep')?.addEventListener('click', guard(async () => watchDone((await runJob(p.name, 'prepare')).id, reload)));
  const pv = el.querySelector('#pv');
  const rlOf = () => {
    const g = (id) => el.querySelector(`#rl-${id}`).value.trim();
    const pr = g('progress');
    return { progress: pr === 'off' ? false : pr || 'top', hook: g('hook') || null, handle: g('handle') || null, cta: g('cta') ? { text: g('cta'), style: g('style') } : null, price: g('price') || null, safe: el.querySelector('#rl-safe').checked };
  };
  const refresh = () => pv && (pv.src = previewUrl(p, { ...draft, reels: rlTouched ? rlOf() : null }));
  let rlTouched = false;
  el.querySelectorAll('[id^=rl-]').forEach((n) => n.addEventListener('change', () => { if (n.id !== 'rl-save') { rlTouched = true; refresh(); } }));
  el.querySelector('#rl-save').onclick = guard(async () => {
    const r = rlOf();
    const off = !r.hook && !r.handle && !r.cta && !r.price && r.progress === false;
    await api('POST', `/projects/${p.name}/patch`, { patch: { reels: off ? false : { progress: r.progress, hook: r.hook, handle: r.handle, cta: r.cta, price: r.price } } });
    toast('Накладки збережено');
    if (p.captured || p.mode === 'media') runJob(p.name, 'prepare');
  });
  for (const k of ['preset', 'style', 'music', 'motion', 'transition', 'textFx', 'quality']) bindPicker(el.querySelector(`#pk-${k}`), (v) => {
    draft[k] = v;
    touched.add(k);
    // a new niche bundle resets the parts it bundles, unless the user picked them by hand already
    if (k === 'preset') ['style', 'music', 'motion', 'transition', 'textFx'].forEach((x) => typeof raw[x] === 'string' && !touched.has(x) && ((draft[x] = ''), touched.add(x)));
    refresh();
  });
  el.querySelector('#tpl').onchange = (e) => ((draft.template = e.target.value), touched.add('template'));
  el.querySelector('#save').onclick = guard(async () => {
    const patch = {};
    // only keys the user touched: an untouched custom object (e.g. a tuned style) must survive
    for (const k of touched) patch[k] = draft[k] || null; // '' → null removes the key
    if (!touched.size) return toast('Нічого не змінено');
    await api('POST', `/projects/${p.name}/patch`, { patch });
    toast('Вигляд збережено');
    if (p.captured || p.mode === 'media') runJob(p.name, 'prepare');
  });
  el.querySelector('#sheet').onclick = guard(() => runJob(p.name, 'presets', ['--preview']));
  el.querySelector('#listen').onclick = guard(() => runJob(p.name, 'presets', ['--listen']));
}

async function tabDirector(el, p, C, reload) {
  const providers = C.director || [];
  el.innerHTML = `<div class="split"><div class="card">
      <h2>LLM-режисер</h2><p class="hint">Аналізує сайт, бренд і ваш промпт і пропонує шаблон, вигляд, тексти бейджів, заголовки, хук, CTA та хештеги. Нічого не змінює, поки ви не натиснете «Застосувати».</p>
      <div class="grid g2"><label class="f"><span>Провайдер</span><select id="d-prov">${providers.map((x) => `<option value="${esc(x.name)}" ${x === providers.find((y) => y.ready) ? 'selected' : ''}>${esc(x.label || x.name)}${x.ready ? '' : ' (не налаштовано)'}</option>`).join('') || '<option value="heuristic">heuristic</option>'}</select></label>
      <label class="f"><span>Модель (необов'язково)</span><input type="text" id="d-model" placeholder="за замовчуванням" list="d-models" /><datalist id="d-models">${providers.flatMap((x) => x.models || []).map((m) => `<option value="${esc(m)}">`).join('')}</datalist></label></div>
      <label class="f"><span>Побажання режисерові</span><textarea id="d-prompt">${esc(p.raw.prompt || '')}</textarea></label>
      <button class="btn primary" id="d-go">Запропонувати</button></div>
    <div class="card" id="d-out"><div class="empty">Пропозиція з’явиться тут</div></div></div>`;
  el.querySelector('#d-go').onclick = guard(async () => {
    const out = el.querySelector('#d-out');
    out.innerHTML = '<div class="empty">Режисер думає…</div>';
    const r = await api('POST', `/projects/${p.name}/direct`, { provider: el.querySelector('#d-prov').value, model: el.querySelector('#d-model').value || undefined, prompt: el.querySelector('#d-prompt').value });
    out.innerHTML = `<h2>Пропозиція <span class="hint">${esc(r.provider || '')} ${esc(r.model || '')}</span></h2>
      ${r.fallback ? `<p class="hint">⚠ ${esc(r.fallback.from)} не відповів (${esc(r.fallback.error || '')}), це офлайн-пропозиція.</p>` : ''}${r.niche ? `<p class="hint">Ніша: ${esc(r.niche)}</p>` : ''}
      ${r.rationale ? `<p>${esc(r.rationale)}</p>` : ''}
      <table class="t">${Object.entries(r.patch || {}).filter(([, v]) => v != null).map(([k, v]) => {
        const mine = p.raw[k] !== undefined;
        const show = (x) => (typeof x === 'string' ? x : JSON.stringify(x, null, 1));
        return `<tr><td><label><input type="checkbox" data-dk="${esc(k)}" ${mine ? '' : 'checked'} /> <b>${esc(k)}</b></label>${mine ? '<div class="hint">у проєкті вже є своє</div>' : ''}</td>
          <td><div class="hint" style="white-space:pre-wrap">${esc(show(v))}</div>${mine ? `<div class="hint" style="white-space:pre-wrap;opacity:.6">зараз: ${esc(show(p.raw[k]))}</div>` : ''}</td></tr>`;
      }).join('')}</table>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="d-apply">Застосувати вибране</button><span class="hint">Позначені поля замінять значення в проєкті; решта лишиться як є.</span></div>`;
    out.querySelector('#d-apply').onclick = guard(async () => {
      const only = [...out.querySelectorAll('[data-dk]:checked')].map((c) => c.dataset.dk);
      if (!only.length) return toast('Нічого не вибрано');
      await api('POST', `/projects/${p.name}/apply-director`, { patch: r.patch, only });
      toast('Пропозицію застосовано');
      if (p.captured || p.mode === 'media') runJob(p.name, 'prepare');
      location.hash = `#/p/${p.name}/look`;
    });
  });
}

const COPY_FIELDS = [
  ['prompt', 'Промпт у терміналі'], ['headline.kicker', 'Картка: надзаголовок'], ['headline.lines.0', 'Картка: рядок 1'], ['headline.lines.1', 'Картка: рядок 2'],
  ['lockup.title', 'Фінальний титр'], ['lockup.tagline', 'Підзаголовок титру'],
  ['features.0', 'Бейдж 1'], ['features.1', 'Бейдж 2'], ['features.2', 'Бейдж 3'], ['features.3', 'Бейдж 4'],
  ['terminal.reply', 'Відповідь Claude у терміналі'], ['terminal.todos.0', 'Todo 1'], ['terminal.todos.1', 'Todo 2'], ['terminal.todos.2', 'Todo 3'], ['terminal.todos.3', 'Todo 4'],
  ['pins.pageLoad.value', 'Пін: швидкість (значення)'], ['pins.mobile.value', 'Пін: мобільна (значення)'],
  ['social.caption', 'Соцмережі: підпис', 'textarea'], ['social.hashtags', 'Соцмережі: хештеги'], ['social.links', 'Соцмережі: посилання'],
];
function setPath(obj, p, v) {
  const keys = p.split('.');
  let o = obj;
  keys.slice(0, -1).forEach((k, i) => {
    const nextIsIdx = /^\d+$/.test(keys[i + 1]);
    o[k] ??= nextIsIdx ? [] : {};
    o = o[k];
  });
  o[keys.at(-1)] = v;
}
function tabCopy(el, p, C, reload) {
  // shown: the project's own value, else what the video uses now (site + template), else defaults
  const shown = p.effective || p.resolved;
  const label = (x) => (x && typeof x === 'object' ? x.label ?? x.text ?? '' : x ?? '');
  const text = (v) => (Array.isArray(v) ? v.map(label).join(', ') : label(v));
  const own = (k) => get(p.raw, k);
  const val = (k) => text(own(k) !== undefined ? own(k) : get(shown, k));
  const ARRAYS = ['features', 'headline.lines', 'terminal.todos'];
  const LISTS = ['social.hashtags', 'social.links']; // edited as comma-separated text
  el.innerHTML = `<div class="card"><p class="hint">Поля показують те, що зараз у відео. Позначені <b>●</b> — ваші значення; решта береться з сайту й шаблону. Очистіть поле, щоб повернути автоматичне значення.</p>
    <div class="grid g2">${COPY_FIELDS.map(([k, l, t]) => {
      const mine = own(k) !== undefined || ARRAYS.some((a) => k.startsWith(`${a}.`) && own(a) !== undefined);
      return `<label class="f"><span>${esc(l)}${mine ? ' <b class="st-done">●</b>' : ''}</span>${t === 'textarea' ? `<textarea data-k="${k}">${esc(val(k))}</textarea>` : `<input type="text" data-k="${k}" value="${esc(val(k))}" />`}</label>`;
    }).join('')}</div>
    <label class="f"><span><input type="checkbox" id="psi" ${shown.pagespeed?.enabled !== false ? 'checked' : ''} /> Показувати картку PageSpeed (цифри: ${esc((shown.pagespeed?.scores || []).join(', '))})</span></label>
    <div class="row"><button class="btn primary" id="save">Зберегти тексти</button></div></div>`;
  el.querySelector('#save').onclick = guard(async () => {
    const patch = {};
    const edits = {};
    el.querySelectorAll('[data-k]').forEach((i) => i.value !== val(i.dataset.k) && (edits[i.dataset.k] = i.value.trim()));
    for (const [k, v] of Object.entries(edits)) {
      const arr = ARRAYS.find((a) => k.startsWith(`${a}.`));
      if (arr) continue; // arrays are rebuilt whole below
      if (LISTS.includes(k)) setPath(patch, k, v ? v.split(',').map((x) => x.trim()).filter(Boolean) : null);
      else setPath(patch, k, v || null); // empty → back to automatic
    }
    for (const arr of ARRAYS) {
      const keys = Object.keys(edits).filter((k) => k.startsWith(`${arr}.`));
      if (!keys.length) continue;
      // start from the project's own items (objects keep their other fields), else what the video shows now
      const base = (own(arr) || get(shown, arr) || []).map((x) => (x && typeof x === 'object' ? { ...x } : x));
      for (const k of keys) {
        const i = +k.split('.').pop();
        const v = edits[k];
        base[i] = base[i] && typeof base[i] === 'object' ? { ...base[i], label: v } : v;
      }
      const items = base.filter((x) => label(x) !== '');
      setPath(patch, arr, items.length ? items : null);
    }
    const psi = el.querySelector('#psi').checked;
    if (psi !== (shown.pagespeed?.enabled !== false)) patch.pagespeed = { enabled: psi };
    if (!Object.keys(patch).length) return toast('Нічого не змінено');
    await api('POST', `/projects/${p.name}/patch`, { patch });
    toast('Тексти збережено');
    if (p.captured || p.mode === 'media') watchDone((await runJob(p.name, 'prepare')).id, reload);
  });
}

function tabAssets(el, p, C, reload) {
  const gen = C.generate || [];
  const bk = p.layout?.brandKit;
  el.innerHTML = `<div class="split"><div class="grid">
      <div class="card"><h2>AI-генерація фото й відео</h2>
        <div class="grid g3"><label class="f"><span>Що</span><select id="g-kind"><option value="image">Фото</option><option value="video">Відео</option></select></label>
          <label class="f"><span>Провайдер</span><select id="g-prov"></select></label>
          <label class="f"><span>Пропорції</span><select id="g-aspect">${['16:9', '9:16', '4:5', '1:1'].map((a) => `<option ${a === ({ reels: '9:16', portrait: '4:5', square: '1:1' }[p.format] || '16:9') ? 'selected' : ''}>${a}</option>`).join('')}</select></label></div>
        <label class="f"><span>Промпт (кілька ідей — кожна з нового рядка, буде окрема генерація)</span><textarea id="g-prompt" placeholder="lifestyle photo of … on a wooden table, soft daylight"></textarea></label>
        <div class="grid g3"><label class="f" id="g-look-box"><span>Стиль фото</span><select id="g-look"><option value="">— без —</option>${Object.entries(C.looks || {}).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select></label>
          <label class="f" id="g-move-box"><span>Рух камери</span><select id="g-move"><option value="">— без —</option>${Object.entries(C.moves || {}).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select></label>
          <label class="f"><span>Обрізати під формат</span><select id="g-fit"><option value="">— як є —</option>${['reels', 'portrait', 'square', 'landscape'].map((f) => `<option ${f === p.format ? 'selected' : ''}>${f}</option>`).join('')}</select></label></div>
        <div class="grid g3"><label class="f"><span>Кількість</span><input type="number" id="g-count" value="2" min="1" max="8" /></label>
          <label class="f"><span>Модель</span><input type="text" id="g-model" placeholder="за замовчуванням" /></label>
          <label class="f"><span>Тривалість відео, с</span><input type="number" id="g-dur" value="5" min="1" max="10" /></label></div>
        <div class="grid g2"><label class="f"><span>Вихідне зображення (фото→відео / фото→фото)</span><select id="g-image"><option value="">—</option>${p.gen.filter((g) => /\.(png|jpe?g|webp)$/i.test(g.file)).map((g) => `<option value="${esc(g.file)}">${esc(g.file.split('/').pop())}</option>`).join('')}</select></label>
          <label class="f" id="g-wf-box"><span>ComfyUI workflow (<a href="#/system">усі</a>)</span><select id="g-wf"><option value="">— за замовчуванням з налаштувань —</option></select></label></div>
        <label class="f"><span><input type="checkbox" id="g-import" /> Додати все згенероване в монтаж (${esc(p.name)}-media)</span></label>
        <div class="row"><button class="btn primary" id="g-go">Згенерувати</button><button class="btn" id="g-auto" title="Шот-ліст із назви товару / сайту (промпт, якщо є, стає темою); для відео — оживити вже згенеровані фото">Авто-шот-ліст (кількість)</button><button class="btn" id="g-dry">Перевірити без генерації</button></div>
        <pre id="g-plan" class="hint" hidden style="white-space:pre-wrap;max-height:260px;overflow:auto"></pre>
        <div id="g-comfy" hidden style="margin-top:14px"></div></div>
      <div class="card"><h2>Згенеровано</h2>${p.gen.length ? `<div class="row" style="margin-bottom:8px"><button class="btn small" id="g-sheet">Лист огляду</button>${p.genSheet?.[0] ? `<a class="btn small" href="/${esc(p.genSheet[0].file)}?v=${Date.now()}" target="_blank">Відкрити лист</a>` : ''}</div>` : ''}<div class="thumbs">${p.gen.map((g) => /\.(mp4|webm|mov)$/i.test(g.file) ? `<figure><video src="/${esc(g.file)}" muted loop onmouseenter="this.play()" onmouseleave="this.pause()"></video><figcaption>${esc(g.file.split('/').pop())}</figcaption></figure>` : `<a href="/${esc(g.file)}" target="_blank"><img src="/${esc(g.file)}" loading="lazy" /></a>`).join('') || '<div class="hint">Поки порожньо</div>'}</div></div>
    </div>
    <div class="grid"><div class="card brand-kit"><h2>Брендкіт сайту</h2>${bk ? brandKitHtml(bk, p) : '<p class="hint">Ще не знято. Брендкіт (логотип, кольори, шрифти) збирається під час захоплення сайту.</p>'}
      ${p.mode !== 'media' ? `<div class="row" style="margin-top:10px"><button class="btn" id="b-cap">Перезахопити сайт</button><button class="btn" id="b-use">Використати брендкіт як стиль</button></div>` : ''}</div>
      <div class="card"><h2>Кадри</h2><div class="thumbs">${p.stills.slice(0, 12).map((s) => `<a href="/${esc(s.file)}" target="_blank"><img src="/${esc(s.file)}" loading="lazy" /></a>`).join('') || '<div class="hint">Кадрів ще немає</div>'}</div></div></div></div>`;
  const kind = el.querySelector('#g-kind');
  const prov = el.querySelector('#g-prov');
  const syncKind = () => {
    el.querySelector('#g-look-box').hidden = kind.value !== 'image';
    el.querySelector('#g-move-box').hidden = kind.value !== 'video';
  };
  const fill = () => (prov.innerHTML = `<option value="auto">auto — перший готовий провайдер</option>` + gen.filter((g) => g.kinds.includes(kind.value)).map((g) => `<option value="${esc(g.name)}">${esc(g.name)} — ${esc(g.label)}${g.ready ? '' : ' (немає ключа)'}</option>`).join(''));
  const wfSel = el.querySelector('#g-wf');
  let workflows = [];
  let stopLive = null;
  const syncComfy = () => {
    const on = prov.value === 'comfyui';
    el.querySelector('#g-wf-box').hidden = !on;
    el.querySelector('#g-comfy').hidden = !on;
    wfSel.innerHTML = '<option value="">— за замовчуванням з налаштувань —</option>' + workflows.filter((w) => w.api && w.kind === kind.value).map((w) => `<option value="${esc(w.file)}">${esc(w.name)} · ${w.nodes} вузлів</option>`).join('');
    if (on && !stopLive) stopLive = comfyLive(el.querySelector('#g-comfy'), { compact: true });
  };
  kind.onchange = () => (fill(), syncComfy(), syncKind());
  prov.onchange = syncComfy;
  fill();
  syncComfy();
  syncKind();
  api('GET', '/comfy/workflows').then((w) => ((workflows = w), syncComfy())).catch(() => {});
  const genArgs = ({ auto = false } = {}) => {
    const prompt = el.querySelector('#g-prompt').value.split('\n').map((x) => x.trim()).filter(Boolean).join(' | ');
    // cropping to a format: generate in that format's proportions, not crop a 16:9 picture down to 9:16
    const fitTo = el.querySelector('#g-fit').value;
    const aspect = { reels: '9:16', portrait: '4:5', square: '1:1', landscape: '16:9' }[fitTo] || el.querySelector('#g-aspect').value;
    const args = ['--provider', prov.value, '--kind', kind.value, '--aspect', aspect];
    if (auto) args.push('--auto', el.querySelector('#g-count').value);
    else args.push('--count', el.querySelector('#g-count').value);
    if (prompt) args.push(`--prompt=${prompt}`);
    const look = el.querySelector('#g-look').value;
    if (look && kind.value === 'image' && !auto) args.push('--look', look);
    const move = el.querySelector('#g-move').value;
    if (move && kind.value === 'video') args.push('--move', move);
    const fit = el.querySelector('#g-fit').value;
    if (fit) args.push('--fit', fit);
    const m = el.querySelector('#g-model').value;
    if (m) args.push('--model', m);
    if (kind.value === 'video') args.push('--duration', el.querySelector('#g-dur').value);
    const img = el.querySelector('#g-image').value;
    if (img && !auto) args.push('--image', img);
    const wf = el.querySelector('#g-wf').value;
    if (wf) args.push('--workflow', wf);
    if (el.querySelector('#g-import').checked) args.push('--import');
    return args;
  };
  el.querySelector('#g-sheet')?.addEventListener('click', guard(async () => watchDone((await runJob(p.name, 'generate', ['--review'])).id, reload)));
  const plan = el.querySelector('#g-plan');
  const aspectSel = el.querySelector('#g-aspect');
  const fitSel = el.querySelector('#g-fit');
  const syncAspect = () => {
    const r = { reels: '9:16', portrait: '4:5', square: '1:1', landscape: '16:9' }[fitSel.value];
    if (r) aspectSel.value = r;
    aspectSel.disabled = !!r;
  };
  fitSel.onchange = syncAspect;
  syncAspect();
  el.querySelector('#g-go').onclick = guard(async () => watchDone((await runJob(p.name, 'generate', genArgs())).id, reload));
  el.querySelector('#g-auto').onclick = guard(async () => watchDone((await runJob(p.name, 'generate', genArgs({ auto: true }))).id, reload));
  // dry run: same job with --dry, its log is the plan (prompts + provider chain)
  el.querySelector('#g-dry').onclick = guard(async () => {
    const useAuto = !el.querySelector('#g-prompt').value.trim() || confirm('Перевірити авто-шот-ліст? (Скасувати — перевірити ваш промпт)');
    const job = await runJob(p.name, 'generate', [...genArgs({ auto: useAuto }), '--dry'].filter((a) => a !== '--import'));
    plan.hidden = false;
    plan.textContent = '…';
    const es = new EventSource(`/api/jobs/${job.id}/events`);
    es.onmessage = (e) => {
      const j = JSON.parse(e.data).job;
      plan.textContent = (j.lines || []).join('\n');
      if (['done', 'failed', 'stopped'].includes(j.status)) es.close();
    };
  });
  el.querySelector('#b-cap')?.addEventListener('click', guard(async () => watchDone((await runJob(p.name, 'capture', ['--recapture'])).id, reload)));
  el.querySelector('#b-use')?.addEventListener('click', guard(async () => {
    await api('POST', `/projects/${p.name}/patch`, { patch: { style: 'brand' } });
    toast('Стиль: brand (з брендкіту)');
    runJob(p.name, 'prepare');
  }));
}
function watchDone(id, cb) {
  const es = new EventSource(`/api/jobs/${id}/events`);
  es.onmessage = (e) => {
    const j = JSON.parse(e.data).job;
    if (['done', 'failed', 'stopped'].includes(j.status)) {
      es.close();
      toast(`${j.label}: ${j.status}`, j.status !== 'done');
      if (j.status === 'done') cb?.();
    }
  };
}

async function tabRender(el, p, C, reload) {
  const jobs = (await api('GET', '/jobs')).filter((j) => j.project === p.name);
  const formats = ['landscape', 'reels', 'portrait', 'square'];
  el.innerHTML = `<div class="split"><div class="grid">
      <div class="card"><h2>Рендер</h2>
        <div class="grid g3"><label class="f"><span>Формат</span><select id="r-format">${formats.map((f) => `<option ${f === p.format ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
          <label class="f"><span>Якість</span><select id="r-quality">${Object.entries(C.quality).map(([k, v]) => `<option value="${k}" ${k === (p.look?.quality?.name || 'final') ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
          <label class="f"><span>Кадри на секундах</span><input type="text" id="r-t" value="2,5,8,11" /></label></div>
        <div class="row">
          ${p.mode !== 'media' ? `<button class="btn" data-cmd="capture">${p.captured ? 'Перезахопити' : 'Захопити сайт'}</button>` : ''}
          <button class="btn" data-cmd="stills">Кадри</button><button class="btn" data-cmd="audio">Звук</button>
          <button class="btn" data-cmd="video">Відео</button><button class="btn primary" data-cmd="all">Повний рендер</button></div>
        <div class="row"><button class="btn" data-cmd="export" ${p.outputs.length ? '' : 'disabled title="Спершу відрендерте відео"'}>Експорт GIF / WebM / постер</button>
          <button class="btn" data-cmd="variants">A/B-варіанти (4 вигляди + кадри)</button></div>
        <label class="f" style="margin-top:10px"><span><input type="checkbox" id="r-stems" /> Звук: також зберегти стеми (drums, bass, music, fx, ui) у work/${esc(p.name)}/stems</span></label>
        <p class="hint">Повний рендер = захоплення (якщо треба) → звук → кадри → зведення з нормалізацією гучності. Прогрес — нижче.</p>
        <p class="hint">A/B-варіанти створюють проєкти ${esc(p.name)}-&lt;вигляд&gt; зі спільними захопленнями й аркуш для порівняння.</p></div>
      <div class="card"><h2>Задачі проєкту</h2><div id="jobs">${jobs.map(jobHtml).join('') || '<div class="hint">Ще не запускались</div>'}</div></div></div>
    <div class="grid"><div class="card"><h2>Відео</h2>${p.outputs.map((o) => `<video class="player" src="/${esc(o.file)}" controls preload="metadata"></video><p class="hint"><a href="/${esc(o.file)}" download>${esc(o.file)}</a> · ${fmtSize(o.size)} · ${fmtDate(o.mtime)}</p>`).join('') || '<div class="hint">Поки немає</div>'}
        ${p.exports?.length ? `<p class="hint">Експорт: ${p.exports.map((f) => `<a href="/${esc(f.file)}" download>${esc(f.file.split('/').pop())}</a> (${fmtSize(f.size)})`).join(' · ')}</p>` : ''}</div>
      ${p.variantsSheet?.length ? `<div class="card"><h2>A/B-варіанти</h2>${p.variantsSheet.map((f) => `<a href="/${esc(f.file)}" target="_blank"><img src="/${esc(f.file)}" style="width:100%;border-radius:8px" /></a>`).join('')}</div>` : ''}
      ${p.presetsPreview.length ? `<div class="card"><h2>Прев’ю пресетів</h2>${p.presetsPreview.filter((f) => /\/(styles|backgrounds|transitions|text|motion)\.png$/.test(f.file)).map((f) => `<a href="/${esc(f.file)}" target="_blank"><img src="/${esc(f.file)}" style="width:100%;border-radius:8px" /></a>`).join('')}
        ${p.presetsPreview.filter((f) => f.file.endsWith('.mp3')).map((f) => `<div class="row" style="margin-top:6px"><span class="grow hint">${esc(f.file.split('/').pop())}</span><audio src="/${esc(f.file)}" controls preload="none"></audio></div>`).join('')}</div>` : ''}</div></div>`;
  bindJobs(el, reload);
  el.querySelectorAll('[data-cmd]').forEach((b) => (b.onclick = guard(async () => {
    const cmd = b.dataset.cmd;
    const fmt = el.querySelector('#r-format').value;
    const args = [];
    if (cmd === 'capture' && p.captured) args.push('--recapture');
    if (['video', 'all', 'stills'].includes(cmd) && fmt !== p.format) args.push('--format', fmt);
    if (['video', 'all'].includes(cmd)) args.push('--quality', el.querySelector('#r-quality').value);
    if (cmd === 'stills') args.push('--t', el.querySelector('#r-t').value);
    if (cmd === 'audio' && el.querySelector('#r-stems').checked) args.push('--stems');
    if (cmd === 'export' && fmt !== p.format) args.push('--format', fmt);
    if (cmd === 'variants') args.push('--n', '4', '--stills');
    const job = await runJob(p.name, cmd, args);
    const box = el.querySelector('#jobs');
    box.insertAdjacentHTML('afterbegin', jobHtml(job));
    bindJobs(box.firstElementChild.parentElement, reload);
  })));
}

async function tabPublish(el, p, C, reload) {
  const plan = p.social;
  const res = p.publishResults?.results || {};
  const platforms = Object.keys(C.platforms);
  el.innerHTML = `<div class="split"><div class="grid">
      <div class="card"><h2>1. Соцкіт</h2><p class="hint">Підписи, мініатюри й план для кожної платформи з готових відео (16:9 для YouTube/Facebook, 9:16 для Reels/TikTok).</p>
        <button class="btn" id="kit">${plan ? 'Оновити соцкіт' : 'Зібрати соцкіт'}</button> <a class="btn small" href="#/p/${esc(p.name)}/copy">Редагувати підписи</a></div>
      ${plan ? `<div class="card"><h2>2. План</h2><table class="t"><tr><th>Платформа</th><th>Файл</th><th>Стан</th><th>Підпис</th></tr>${Object.entries(plan.platforms)
        .map(([k, x]) => `<tr><td><b>${esc(x.label)}</b>${x.thumbnail ? `<div><img src="/${esc(x.thumbnail)}" style="width:120px;border-radius:6px;margin-top:4px" /></div>` : ''}</td>
          <td class="hint">${esc(x.file || 'немає потрібного формату')}</td>
          <td><span class="pill ${x.status === 'ready' ? 'ok' : 'warn'}">${esc(x.status)}</span>${(x.warnings || []).map((w) => `<div class="hint">${esc(w)}</div>`).join('')}</td>
          <td><div class="hint" style="white-space:pre-wrap;max-height:120px;overflow:auto">${esc(x.title ? `${x.title}\n\n` : '')}${esc(x.caption || '')}</div></td></tr>`).join('')}</table></div>` : ''}
    </div>
    <div class="grid"><div class="card"><h2>3. Публікація</h2>
        <div class="row">${platforms.map((k) => `<label><input type="checkbox" data-pf="${k}" ${plan?.platforms?.[k]?.status === 'ready' ? 'checked' : ''} /> ${esc(C.platforms[k].label)}</label>`).join('')}</div>
        <label class="f" style="margin-top:10px"><span>Публічний URL відео для Instagram (Instagram забирає файл за посиланням)</span><input type="url" id="vu" /></label>
        <label class="f"><span><input type="checkbox" id="force" /> Опублікувати повторно там, де вже опубліковано</span></label>
        <div class="row"><button class="btn" id="dry">Пробний запуск</button><button class="btn danger" id="go">Опублікувати…</button></div>
        <p class="hint">Ключі: змінні середовища або social.local.json. Без підтвердження нічого не публікується.</p></div>
      <div class="card"><h2>Результати</h2>${Object.keys(res).length ? `<table class="t">${Object.entries(res).map(([k, r]) => `<tr><td><b>${esc(k)}</b></td><td><span class="pill ${r.ok ? 'ok' : 'bad'}">${r.ok ? (r.dryRun ? 'пробний' : r.skipped ? 'вже опубліковано' : 'опубліковано') : 'помилка'}</span></td><td class="hint">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a>` : esc(r.error || r.reason || r.at || '')}</td></tr>`).join('')}</table>` : '<div class="hint">Ще не публікувалось</div>'}</div></div></div>`;
  const chosen = () => [...el.querySelectorAll('[data-pf]:checked')].map((c) => c.dataset.pf).join(',');
  const args = (yes) => {
    if (!chosen()) throw new Error('Оберіть хоча б одну платформу');
    const a = ['--platforms', chosen()];
    const vu = el.querySelector('#vu').value;
    if (vu) a.push('--video-url', vu);
    if (el.querySelector('#force').checked) a.push('--force');
    if (yes) a.push('--yes');
    return a;
  };
  el.querySelector('#kit').onclick = guard(async () => watchDone((await runJob(p.name, 'social')).id, reload));
  el.querySelector('#dry').onclick = guard(async () => watchDone((await runJob(p.name, 'publish', args(false))).id, reload));
  el.querySelector('#go').onclick = () => !chosen() ? toast('Оберіть хоча б одну платформу', true) : modal(`<h2>Опублікувати «${esc(p.name)}»?</h2><p>Платформи: <b>${esc(chosen() || '—')}</b>. Відео буде завантажено від вашого імені. Введіть <b>publish</b>, щоб підтвердити.</p>
      <input type="text" id="cf" /><div class="row" style="margin-top:12px"><span class="grow"></span><button class="btn" data-close>Скасувати</button><button class="btn danger" id="ok">Опублікувати</button></div>`,
  (m, close) => {
    m.querySelector('[data-close]').onclick = close;
    m.querySelector('#ok').onclick = guard(async () => {
      if (m.querySelector('#cf').value.trim() !== 'publish') return toast('Введіть publish для підтвердження', true);
      const job = await runJob(p.name, 'publish', args(true), { confirm: 'publish' });
      close();
      watchDone(job.id, reload);
    });
  });
}

// ── ComfyUI live panel (System page + Assets tab) ─────────────────────────
function comfyLive(box, { compact = false } = {}) {
  box.innerHTML = '<div class="hint">Підключення до ComfyUI…</div>';
  const es = new EventSource('/api/comfy/events');
  let previewSeq = 0;
  const draw = (st) => {
    const r = st.run;
    const step = r?.max ? r.value / r.max : 0;
    const overall = r?.total ? Math.min(1, (r.done + step) / r.total) : null;
    const last = st.last;
    box.innerHTML = `<div class="comfy-live">
      <div class="row"><b>ComfyUI</b><span class="pill ${st.connected ? 'ok' : 'bad'}">${st.connected ? 'на звʼязку' : 'немає звʼязку'}</span>
        ${st.queueRemaining != null ? `<span class="pill">у черзі: ${st.queueRemaining}</span>` : ''}<span class="grow"></span>
        ${r ? `<button class="btn small danger" data-ci="interrupt">⏹ Перервати</button>` : ''}</div>
      ${r ? `<div class="live-grid"><div>
          <div class="hint">Вузол ${esc(r.node || '…')} ${r.nodeType ? `· <b>${esc(r.nodeType)}</b>` : ''} · ${fmtSecs((Date.now() - r.startedAt) / 1000)}</div>
          <div class="row"><span class="grow">Крок</span><span class="hint">${r.max ? `${r.value}/${r.max}` : '—'}</span></div><div class="bar"><i style="width:${(step * 100).toFixed(1)}%"></i></div>
          ${overall != null ? `<div class="row"><span class="grow">Увесь граф</span><span class="hint">${Math.min(r.done, r.total)}/${r.total} вузлів${r.cached ? ` · ${r.cached} з кешу` : ''}</span></div><div class="bar"><i style="width:${(overall * 100).toFixed(1)}%"></i></div>` : ''}
        </div>${previewSeq ? `<img class="live-preview" src="/api/comfy/preview?s=${previewSeq}" alt="preview" />` : ''}</div>`
        : `<div class="hint">${st.connected ? 'Зараз нічого не генерується.' : esc(`Не вдається підключитися до ${st.base}. Запустіть ComfyUI або змініть адресу на сторінці «Система».`)}</div>`}
      ${last && !compact ? `<div class="hint">Останнє: <span class="st-${last.status === 'success' ? 'done' : last.status === 'error' ? 'failed' : 'stopped'}">${esc(last.status)}</span> · ${fmtSecs(last.seconds)} · ${fmtDate(last.at)}${last.error ? ` · ${esc(last.error)}` : ''}</div>` : ''}
    </div>`;
    box.querySelector('[data-ci="interrupt"]')?.addEventListener('click', guard(() => api('POST', '/comfy/interrupt')));
  };
  let lastState = null;
  es.onmessage = (e) => {
    if (!document.body.contains(box)) return es.close();
    const ev = JSON.parse(e.data);
    if (ev.type === 'state') draw((lastState = ev.state));
    if (ev.type === 'preview') {
      previewSeq = ev.seq;
      const img = box.querySelector('.live-preview');
      if (img) img.src = `/api/comfy/preview?s=${previewSeq}`;
      else if (lastState) draw(lastState);
    }
  };
  const tick = setInterval(() => lastState?.run && document.body.contains(box) && draw(lastState), 1000); // elapsed time
  const stop = () => (es.close(), clearInterval(tick));
  onLeave(stop);
  return stop;
}

// header chip: ComfyUI busy / idle, visible on every page
let chipStream = null;
function startComfyChip() {
  const chip = document.getElementById('comfy-chip');
  if (!chip) return;
  chipStream?.close();
  const es = (chipStream = new EventSource('/api/comfy/events'));
  es.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    if (ev.type !== 'state') return;
    const st = ev.state;
    const r = st.run;
    chip.className = `chip ${st.connected ? (r ? 'busy' : 'on') : 'off'}`;
    chip.textContent = !st.connected ? 'ComfyUI ○' : r ? `ComfyUI ${r.max ? Math.round((r.value / r.max) * 100) : 0}%${st.queueRemaining > 1 ? ` +${st.queueRemaining - 1}` : ''}` : 'ComfyUI ●';
    chip.title = st.connected ? (r ? `${r.nodeType || 'вузол ' + r.node}: ${r.value}/${r.max}` : 'ComfyUI вільний') : `ComfyUI недоступний (${st.base})`;
  };
}
startComfyChip();

async function viewSystem() {
  app.innerHTML = `<h1>Система</h1><p class="sub">Стан машини, черги студії й локальних AI-серверів. Оновлюється кожні 5 секунд.</p>
    <div class="grid g2" id="sys-top"><div class="card"><div class="hint">Завантаження…</div></div></div>
    <h2 style="margin-top:22px">ComfyUI</h2>
    <div class="split"><div class="grid"><div class="card" id="c-live"></div><div class="card" id="c-status"></div><div class="card" id="c-history"><h3>Історія</h3><div class="hint">…</div></div></div>
      <div class="grid"><div class="card" id="c-settings"></div><div class="card" id="c-wf"><h3>Workflows</h3><div class="hint">…</div></div><div class="card" id="c-models"><h3>Моделі</h3><button class="btn small" id="c-load-models">Показати моделі</button></div></div></div>
    <h2 style="margin-top:22px">Інші локальні сервери</h2><div class="grid g3" id="s-other"></div>`;
  comfyLive(document.getElementById('c-live'));
  const projects = (await api('GET', '/projects').catch(() => [])).filter((p) => !p.error).map((p) => p.name);

  async function refresh() {
    const d = await api('GET', '/system');
    const s = d.system;
    const j = d.jobs;
    document.getElementById('sys-top').innerHTML = `
      <div class="card"><h3>Студія</h3>
        ${j.running.length ? j.running.map((r) => `<div><b>${esc(r.label)}</b> <span class="hint">${r.progress ? `${r.progress.done}/${r.progress.total} кадрів · ${r.progress.fps} fps` : 'виконується'}</span><div class="bar"><i style="width:${r.progress ? (r.progress.done / r.progress.total) * 100 : 5}%"></i></div></div>`).join('') : '<div class="hint">Зараз нічого не виконується</div>'}
        <div style="margin-top:8px"><span class="pill">у черзі ${j.queued}</span><span class="pill ok">готово ${j.done}</span><span class="pill ${j.failed ? 'bad' : ''}">помилок ${j.failed}</span> <a class="btn small" href="#/queue">Черга</a></div></div>
      <div class="card"><h3>Машина</h3>
        <div class="row"><span class="grow">CPU · ${s.cpus} ядер</span><span class="hint">навантаження ${s.load.map((x) => x.toFixed(1)).join(' / ')}</span></div>
        <div class="bar"><i style="width:${Math.min(100, (s.load[0] / s.cpus) * 100).toFixed(0)}%"></i></div>
        ${meter(s.mem.total - s.mem.free, s.mem.total, 'Памʼять')}
        ${s.disk ? meter(s.disk.total - s.disk.free, s.disk.total, 'Диск') : ''}
        <div class="hint" style="margin-top:6px">work/ ${fmtSize(s.usage.work)} · out/ ${fmtSize(s.usage.out)}</div>
        <div style="margin-top:6px"><span class="pill ok">Node ${esc(s.node)}</span><span class="pill ${s.tools.ffmpeg ? 'ok' : 'bad'}">ffmpeg ${esc(s.tools.ffmpeg || 'не знайдено')}</span><span class="pill ${s.tools.chromium ? 'ok' : 'bad'}">Chromium ${s.tools.chromium ? '✓' : 'не встановлено'}</span></div></div>`;

    const c = d.comfy;
    document.getElementById('c-status').innerHTML = c.online
      ? `<h3>Сервер</h3><div class="row"><span class="pill ok">онлайн</span><span class="hint">${esc(c.base)} · ComfyUI ${esc(c.version || '?')} · Python ${esc(c.python || '?')} · PyTorch ${esc(c.torch || '?')}</span><span class="grow"></span><a class="btn small" href="${esc(c.base)}" target="_blank" rel="noopener">Відкрити ComfyUI ↗</a></div>
        ${c.devices.map((g) => `<div style="margin-top:10px"><b>${esc(g.name.replace(/^cuda:\d+\s*/, '').replace(/\s*:\s*cudaMallocAsync/, ''))}</b>${g.vramTotal ? meter(g.vramTotal - g.vramFree, g.vramTotal, 'VRAM') : ''}${g.torchTotal ? `<div class="hint">PyTorch тримає ${fmtSize(g.torchTotal)} (вільно ${fmtSize(g.torchFree)})</div>` : ''}</div>`).join('')}
        ${c.ram ? meter(c.ram.total - c.ram.free, c.ram.total, 'RAM ComfyUI-хоста') : ''}
        <h3 style="margin-top:12px">Черга ComfyUI</h3>
        ${[...c.running.map((x) => ({ ...x, st: 'running' })), ...c.pending.map((x) => ({ ...x, st: 'queued' }))].map((x) => `<div class="row"><span class="st-${x.st}">${x.st === 'running' ? 'виконується' : 'чекає'}</span><span class="hint">#${x.number} · ${x.nodes} вузлів · ${x.client === 'store-promo-studio' ? 'зі студії' : esc(x.client || 'інший клієнт')}</span><span class="grow"></span>${x.st === 'queued' ? `<button class="btn small" data-rm="${esc(x.id)}">Прибрати</button>` : ''}</div>`).join('') || '<div class="hint">Порожньо</div>'}
        <div class="row" style="margin-top:10px"><button class="btn small danger" data-ca="interrupt">⏹ Перервати поточне</button><button class="btn small" data-ca="clear">Очистити чергу</button><button class="btn small" data-ca="free">Звільнити VRAM</button></div>`
      : `<h3>Сервер</h3><div class="row"><span class="pill bad">${esc(c.error || 'недоступний')}</span><span class="hint">${esc(c.base)}</span></div>
        <p class="hint">Запустіть ComfyUI (<code>python main.py --listen 127.0.0.1 --port 8188</code>) або вкажіть адресу праворуч. Генерація через ComfyUI і живий прогрес зʼявляться автоматично.</p>`;
    const st = document.getElementById('c-status');
    st.querySelectorAll('[data-ca]').forEach((b) => (b.onclick = guard(async () => {
      if (b.dataset.ca === 'clear' && !confirm('Прибрати всі задачі, що чекають у черзі ComfyUI?')) return;
      await api('POST', `/comfy/${b.dataset.ca}`);
      toast({ interrupt: 'Перервано', clear: 'Чергу очищено', free: 'Моделі вивантажено з VRAM' }[b.dataset.ca]);
      refresh();
    })));
    st.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = guard(async () => (await api('POST', '/comfy/remove', { id: b.dataset.rm }), refresh()))));

    document.getElementById('s-other').innerHTML = d.services.map((x) => `<div class="card"><div class="row"><b class="grow">${esc(x.label)}</b><span class="pill ${x.online ? 'ok' : ''}">${x.online ? 'онлайн' : esc(x.error)}</span></div><div class="hint">${esc(x.url)}</div>
      ${x.name === 'a1111' && x.online ? (x.busy ? `<div style="margin-top:8px">${esc(x.job)} · крок ${x.step ?? '?'}/${x.steps ?? '?'} · ще ${fmtSecs(x.eta)}</div><div class="bar"><i style="width:${(x.progress * 100).toFixed(0)}%"></i></div>` : '<div class="hint" style="margin-top:8px">вільний</div>') : ''}
      ${x.name === 'ollama' && x.online ? `<div style="margin-top:8px">${x.loaded.length ? x.loaded.map((m) => `<div><b>${esc(m.name)}</b> <span class="hint">у VRAM ${fmtSize(m.vram)}</span></div>`).join('') : '<span class="hint">жодна модель не завантажена</span>'}</div><div class="hint">моделей: ${x.models.length}</div>` : ''}
      ${x.name === 'lmstudio' && x.online ? `<div class="hint" style="margin-top:8px">${esc(x.models.slice(0, 6).join(', ') || 'моделей немає')}</div>` : ''}</div>`).join('');
  }

  async function history() {
    const box = document.getElementById('c-history');
    try {
      const h = await api('GET', '/comfy/history?max=24');
      box.innerHTML = `<div class="row"><h3 class="grow">Історія</h3><button class="btn small" id="c-hist-r">Оновити</button></div>
        <label class="f"><span>Імпортувати в проєкт</span><select id="c-proj">${projects.map((n) => `<option>${esc(n)}</option>`).join('')}</select></label>
        <div class="thumbs">${h.flatMap((e) => e.files.map((f) => {
          const q = new URLSearchParams(f).toString();
          const media = /\.(mp4|webm|mov)$/i.test(f.filename) ? `<video src="/api/comfy/view?${q}" muted loop onmouseenter="this.play()" onmouseleave="this.pause()"></video>` : `<img src="/api/comfy/view?${q}" loading="lazy" />`;
          return `<figure>${media}<figcaption class="row"><span class="grow">${esc(f.filename)} · ${fmtSecs(e.seconds)}</span><button class="btn small" data-imp='${esc(JSON.stringify(f))}'>＋</button></figcaption></figure>`;
        })).join('') || '<div class="hint">Немає результатів</div>'}</div>
        ${h.filter((e) => e.error).slice(0, 3).map((e) => `<div class="hint st-failed">#${e.number}: ${esc(e.error)}</div>`).join('')}`;
      box.querySelector('#c-hist-r').onclick = history;
      box.querySelectorAll('[data-imp]').forEach((b) => (b.onclick = guard(async () => {
        const project = box.querySelector('#c-proj').value;
        if (!project) return toast('Спершу створіть проєкт', true);
        const r = await api('POST', '/comfy/import', { project, ...JSON.parse(b.dataset.imp) });
        toast(`Додано в ${r.file}`);
      })));
    } catch (e) {
      box.innerHTML = `<h3>Історія</h3><div class="hint">${esc(e.message)}</div>`;
    }
  }

  async function settings() {
    const [{ settings: st, keys }, wfs] = await Promise.all([api('GET', '/settings'), api('GET', '/comfy/workflows').catch(() => [])]);
    const field = (k, label, ph) => `<label class="f"><span>${label}${st[k].fromEnv ? ` <span class="pill warn">з ${esc(st[k].env)}</span>` : ''}</span><input type="text" data-set="${k}" value="${esc(st[k].value)}" placeholder="${esc(ph)}" ${st[k].fromEnv ? 'disabled' : ''} /></label>`;
    const wfSelect = (k, kind, label) => `<label class="f"><span>${label}</span><select data-set="${k}" ${st[k].fromEnv ? 'disabled' : ''}><option value="">—</option>${wfs.filter((w) => w.api && w.kind === kind).map((w) => `<option value="${esc(w.file)}" ${w.file === st[k].value ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label>`;
    document.getElementById('c-settings').innerHTML = `<h3>Налаштування</h3>
      ${field('comfyui', 'Адреса ComfyUI', 'http://127.0.0.1:8188')}
      ${wfSelect('comfyuiImageWorkflow', 'image', 'Workflow для фото за замовчуванням')}${wfSelect('comfyuiVideoWorkflow', 'video', 'Workflow для відео за замовчуванням')}
      ${field('a1111', 'Адреса AUTOMATIC1111 / Forge', 'http://127.0.0.1:7860')}
      ${field('llmBaseUrl', 'Локальна LLM для режисера (OpenAI-сумісна)', 'http://127.0.0.1:11434/v1')}${field('llmModel', 'Модель LLM', 'qwen3:14b')}
      <div class="row"><button class="btn primary" id="set-save">Зберегти</button><span class="hint">providers.local.json · ключі API тут не показуються: ${Object.entries(keys).filter(([, v]) => v).map(([k]) => esc(k)).join(', ') || 'жодного'}</span></div>`;
    document.getElementById('set-save').onclick = guard(async () => {
      const body = {};
      document.querySelectorAll('#c-settings [data-set]:not([disabled])').forEach((i) => (body[i.dataset.set] = i.value));
      await api('PUT', '/settings', body);
      CAT = null; // provider readiness changed
      toast('Налаштування збережено');
      refresh();
    });
    document.getElementById('c-wf').innerHTML = `<h3>Workflows</h3><p class="hint">Експортуйте граф у ComfyUI через «Save (API format)» у <code>comfyui-workflows/</code>; плейсхолдери <code>{{prompt}}</code>, <code>{{seed}}</code>, <code>{{frames}}</code>… підставляє студія.</p>
      <table class="t">${wfs.map((w) => `<tr><td><b>${esc(w.name)}</b><div class="hint">${esc(w.file)}</div></td><td><span class="pill">${esc(w.kind || '?')}</span>${w.api ? `<span class="pill">${w.nodes} вузлів</span>` : `<span class="pill bad">${esc(w.error ? 'помилка JSON' : 'не API-формат')}</span>`}</td><td class="hint">${esc((w.placeholders || []).map((x) => `{{${x}}}`).join(' ')) || '<span class="st-failed">без плейсхолдерів</span>'}</td></tr>`).join('') || '<tr><td class="hint">Workflow не знайдено</td></tr>'}</table>`;
  }

  document.getElementById('c-load-models').onclick = guard(async () => {
    const box = document.getElementById('c-models');
    box.innerHTML = '<h3>Моделі</h3><div class="hint">Завантаження…</div>';
    const m = await api('GET', '/comfy/models');
    box.innerHTML = `<h3>Моделі</h3>${Object.entries(m).map(([k, list]) => `<details><summary><b>${esc(k)}</b> <span class="hint">${list.length}</span></summary><div class="hint" style="white-space:pre-wrap">${esc(list.join('\n'))}</div></details>`).join('') || '<div class="hint">Порожньо</div>'}`;
  });

  await Promise.all([refresh().catch((e) => toast(e.message, true)), settings().catch(() => {}), history()]);
  const t = setInterval(() => document.getElementById('sys-top') && refresh().catch(() => {}), 5000);
  onLeave(() => clearInterval(t));
}

// ── router ──────────────────────────────────────────────────────────────
async function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b, c] = h.split('/');
  cleanups.splice(0).forEach((fn) => {
    try {
      fn();
    } catch {}
  });
  document.querySelectorAll('[data-nav]').forEach((n) => n.classList.toggle('on', n.dataset.nav === (a === 'p' ? 'projects' : a || 'projects')));
  try {
    if (a === 'p' && b) await viewProject(decodeURIComponent(b), c);
    else if (a === 'templates') await viewTemplates();
    else if (a === 'catalog') await viewCatalog();
    else if (a === 'queue') await viewQueue();
    else if (a === 'system') await viewSystem();
    else await viewProjects();
  } catch (e) {
    app.innerHTML = e.message === OFFLINE ? `<div class="empty">${esc(OFFLINE)}</div>` : `<div class="empty">Помилка: ${esc(e.message)}</div>`;
  }
}
addEventListener('hashchange', route);
route();
