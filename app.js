/* عيلتنا — صفحة العيلة مع قاعدة بيانات وإشعارات فورية. */
(() => {
  'use strict';

  const PEOPLE = [
    {
      id: 'tarek', name: 'طارق', tag: 'الرئيس', emoji: '😄', accent: '#e09a5b', dark: '#241813', reports: true,
    },
    {
      id: 'adham', name: 'ادهم', tag: 'الابن', emoji: '⚽😄', accent: '#4f9d86', dark: '#10231d',
      strict: true,
      items: [
        { id: 'institute', label: 'المعهد', emoji: '🎓', type: 'time' },
        { id: 'course', label: 'الكورس', emoji: '📚', type: 'time' },
        { id: 'club', label: 'النادي', emoji: '⚽', type: 'time' },
        { id: 'gym', label: 'الجيم', emoji: '💪', type: 'time' },
        { id: 'prayer', label: 'صليت اليوم؟', emoji: '🕌', type: 'decision' },
        { id: 'help_mom', label: 'ساعدت ماما؟', emoji: '❤️', type: 'decision' },
      ],
    },
    {
      id: 'salma', name: 'سلمى', tag: 'الملكة 👑', emoji: '😘', accent: '#b98bd2', dark: '#20162b',
      items: [
        { id: 'school1', label: 'مدرسة', emoji: '🏫', type: 'decision' },
        { id: 'lesson1', label: 'درس', emoji: '📖', type: 'decision' },
        { id: 'lesson2', label: 'درس', emoji: '📝', type: 'decision' },
        { id: 'school2', label: 'مدرسة', emoji: '🎒', type: 'decision' },
        { id: 'outing', label: 'خروجة', emoji: '🌿', type: 'decision' },
        { id: 'friend', label: 'موعد مع صديقة', emoji: '👭', type: 'decision' },
        { id: 'prayer', label: 'صلاة', emoji: '🕌', type: 'decision' },
      ],
    },
    {
      id: 'iman', name: 'ايمان', tag: 'ماما', emoji: '😍', accent: '#c9798d', dark: '#2a1620',
      items: [
        { id: 'sugar', label: 'قياس السكر', emoji: '💗', type: 'decision' },
        { id: 'series', label: 'شفت المسلسل؟', emoji: '📺', type: 'decision' },
        { id: 'need', label: 'ناقصك حاجة؟', emoji: '❤️', type: 'decision' },
        { id: 'tease', label: 'عاكسها', emoji: '😜', type: 'decision' },
        { id: 'love', label: 'تحبنا؟', emoji: '🥰', type: 'decision' },
      ],
    },
  ];

  const CHIPS = [
    { key: 'yes', emoji: '😄', label: 'نعم' },
    { key: 'no', emoji: '😅', label: 'لا' },
    { key: 'later', emoji: '🤔', label: 'لسه مش عارف' },
  ];
  const STORE = 'network-family-photos.v1';
  const CLIENT = Math.random().toString(36).slice(2);
  let picks = {};
  try { picks = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (_) { picks = {}; }
  let answers = new Map();

  const $ = (s, root = document) => root.querySelector(s);
  const app = $('#app');
  const personById = (id) => PEOPLE.find((p) => p.id === id);
  const photoPath = (id, i) => `photos/${id}-${i + 1}.jpg`;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const keyOf = (person, item) => `${person}-${item}`;
  const labelOf = (person, item) => personById(person)?.items?.find((i) => i.id === item)?.label || item;

  function save() { try { localStorage.setItem(STORE, JSON.stringify(picks)); } catch (_) {} }
  function updateCount() {
    const badge = $('#answerCount');
    if (!badge) return;
    badge.textContent = String(answers.size);
    badge.hidden = answers.size === 0;
  }
  async function api(path, options) {
    const res = await fetch(path, { cache: 'no-store', ...options });
    if (res.status === 401) { location.href = '/login'; throw new Error('login'); }
    return res;
  }
  async function postAnswer(key, choice, label) {
    const split = key.indexOf('-');
    try {
      await api('/api/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ person: key.slice(0, split), item: key.slice(split + 1), choice, label, client: CLIENT }),
      });
    } catch (_) { /* الإجابة تفضل محلية لو الخادم مش متاح */ }
  }

  function chipsHtml(p, item) {
    const key = keyOf(p.id, item.id);
    const options = p.strict ? CHIPS.filter((c) => c.key !== 'later') : CHIPS;
    return `<div class="chips" role="group" aria-label="${esc(item.label)}">
      ${options.map((c) => `<button type="button" class="chip ${picks[key] === c.key ? 'picked' : ''}"
        data-chip="${c.key}" data-key="${key}" data-label="${esc(item.label)}"
        aria-pressed="${picks[key] === c.key}" aria-label="${c.label}"><span>${c.emoji}</span><small>${c.label}</small></button>`).join('')}
    </div>`;
  }

  function itemHtml(p, item) {
    const key = keyOf(p.id, item.id);
    if (item.type === 'time') {
      return `<div class="item-row time-item">
        <p class="item-label">${item.emoji} ${esc(item.label)}</p>
        <div class="time-edit"><input id="time-${key}" type="text" maxlength="60" value="${esc(picks[key] || '')}" placeholder="اكتب الوقت بنفسك" aria-label="وقت ${esc(item.label)}"><button type="button" class="time-save" data-save-time="${key}" data-label="${esc(item.label)}">حفظ</button></div>
      </div>`;
    }
    return `<div class="item-row"><p class="item-label">${item.emoji} ${esc(item.label)}</p>${chipsHtml(p, item)}</div>`;
  }

  function homeHtml() {
    const collage = PEOPLE.filter((p) => !p.reports).flatMap((p) => [0, 2].map((i) => `<img src="${photoPath(p.id, i)}" alt="" loading="lazy">`)).join('');
    return `
      <section class="home">
        <div class="collage" aria-hidden="true">${collage}</div>
        <div class="home-inner">
          <div class="home-copy">
            <p class="hi">لمّة البيت 😄</p>
            <h1>عيلتنا<span>😍</span></h1>
            <p class="lead">أربع قلوب.. وخمس صور لكل واحد.</p>
            <p class="hint">اختار واحد وافتتح صفحته 👇</p>
          </div>
          <div class="people-grid">
            ${PEOPLE.map((p, i) => `
              <a class="person-tile" href="#${p.id}" style="--accent:${p.accent};--dark:${p.dark};--d:${i * .12}s">
                <img src="${photoPath(p.id, 0)}" alt="${p.name}" loading="lazy">
                <div class="tile-shade"></div>
                <div class="tile-text"><strong>${p.name}</strong><small>${p.tag}</small></div>
                <span class="tile-emoji">${p.emoji}</span>
              </a>`).join('')}
          </div>
          <p class="footer-note">كل حاجة هنا بعد كلمة الدخول ❤️</p>
        </div>
      </section>`;
  }

  function reportsHtml(p) {
    return `
      <section class="person" style="--accent:${p.accent};--dark:${p.dark}">
        <div class="person-head">
          <a class="back" href="#" aria-label="رجوع"><svg class="icon"><use href="#i-arrow"></use></svg></a>
          <div class="head-copy"><p class="tag">صفحة ${p.tag}</p><h1>${p.name} <span>${p.emoji}</span></h1><p class="sub">تقارير العيلة.. بتتحدّث لوحدها.</p></div>
        </div>
        <div class="photo-strip">${[0, 1, 2, 3, 4].map((i) => `<img src="${photoPath(p.id, i)}" alt="${p.name} ${i + 1}" loading="lazy">`).join('')}</div>
        <div class="reports" id="reports"><p class="loading">بيجمّع التقارير…</p></div>
        <nav class="switch">${PEOPLE.map((pr) => `<a href="#${pr.id}" class="${pr.id === p.id ? 'on' : ''}" style="--accent:${pr.accent}">${pr.name}</a>`).join('')}</nav>
      </section>`;
  }

  function personHtml(p) {
    return `
      <section class="person" style="--accent:${p.accent};--dark:${p.dark}">
        <div class="person-bg" aria-hidden="true"><span>😄</span><span>😝</span><span>😘</span></div>
        <div class="person-head">
          <a class="back" href="#" aria-label="رجوع"><svg class="icon"><use href="#i-arrow"></use></svg></a>
          <div class="head-copy"><p class="tag">صفحة ${p.tag}</p><h1>${p.name} <span>${p.emoji}</span></h1><p class="sub">خمس صور.. وكل صورة ليها حكاية.</p></div>
        </div>
        <div class="photo-grid">
          ${[0, 1, 2, 3, 4].map((i, n) => `
            <article class="photo-card ${n === 0 ? 'wide' : ''}" style="--d:${n * .13}s">
              <div class="photo-wrap"><img src="${photoPath(p.id, n)}" alt="${p.name} ${n + 1}" loading="${n === 0 ? 'eager' : 'lazy'}"></div>
            </article>`).join('')}
        </div>
        <div class="little">
          <p class="little-title">حاجات صغيرة 😉</p>
          ${p.items.map((item) => itemHtml(p, item)).join('')}
        </div>
        <nav class="switch">${PEOPLE.map((pr) => `<a href="#${pr.id}" class="${pr.id === p.id ? 'on' : ''}" style="--accent:${pr.accent}">${pr.name}</a>`).join('')}</nav>
      </section>`;
  }

  function renderReportRows(rows) {
    const holder = $('#reports');
    if (!holder) return;
    holder.innerHTML = '';
    const others = PEOPLE.filter((p) => !p.reports);
    if (!rows.length) {
      holder.innerHTML = '<p class="loading">لسه مفيش إجابات.. أول ما يجي واحد هيظهر هنا.</p>';
      return;
    }
    others.forEach((p) => {
      const mine = rows.filter((r) => r.person === p.id);
      if (!mine.length) return;
      const card = document.createElement('article');
      card.className = 'report-card';
      card.style.setProperty('--accent', p.accent);
      const head = document.createElement('div');
      head.className = 'report-head';
      head.innerHTML = `<span class="report-avatar">${esc(p.name.charAt(0))}</span><div><strong>${esc(p.name)}</strong><small>${esc(p.tag)}</small></div><span class="report-count">${mine.length}</span>`;
      card.appendChild(head);
      mine.forEach((r) => {
        const line = document.createElement('div');
        line.className = 'report-line';
        const label = document.createElement('span');
        label.textContent = labelOf(r.person, r.item);
        const value = document.createElement('strong');
        value.textContent = r.choice === 'yes' ? 'نعم 😄' : r.choice === 'no' ? 'لا 😅' : r.choice === 'later' ? 'لسه مش عارف 🤔' : r.choice;
        line.append(label, value);
        card.appendChild(line);
      });
      holder.appendChild(card);
    });
  }

  async function loadReports() {
    try {
      const res = await api('/api/answers');
      const rows = await res.json();
      rows.forEach((a) => answers.set(`${a.person}|${a.item}`, a));
      updateCount();
      renderReportRows(rows);
    } catch (_) { /* تم التحويل لصفحة الدخول */ }
  }

  function render() {
    const id = (location.hash || '').replace('#', '');
    const p = personById(id);
    document.title = p ? `${p.name} 😍` : 'عيلتنا 😍';
    app.innerHTML = p ? (p.reports ? reportsHtml(p) : personHtml(p)) : homeHtml();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (p?.reports) loadReports();
  }

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  document.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (chip) {
      const row = chip.closest('.chips');
      row.querySelectorAll('.chip').forEach((b) => {
        const on = b === chip;
        b.classList.toggle('picked', on);
        b.setAttribute('aria-pressed', String(on));
      });
      picks[chip.dataset.key] = chip.dataset.chip;
      save();
      postAnswer(chip.dataset.key, chip.dataset.chip, chip.dataset.label);
      const bubble = document.createElement('span');
      bubble.className = 'pop';
      bubble.textContent = chip.querySelector('span').textContent;
      (row.closest('.item-row') || row).appendChild(bubble);
      setTimeout(() => bubble.remove(), 750);
      return;
    }
    const timeBtn = event.target.closest('[data-save-time]');
    if (timeBtn) {
      const input = $(`#time-${timeBtn.dataset.saveTime}`);
      const value = (input?.value || '').trim();
      if (!value) { input?.focus(); toast('اكتب الوقت أولًا'); return; }
      picks[timeBtn.dataset.saveTime] = value;
      save();
      postAnswer(timeBtn.dataset.saveTime, value, timeBtn.dataset.label);
      toast('اتحفظ الوقت ✅');
      return;
    }
    if (event.target.closest('[data-home]')) { event.preventDefault(); location.hash = ''; }
  });

  $('#shareBtn').addEventListener('click', async () => {
    const url = location.href.split('#')[0];
    try { await navigator.clipboard.writeText(url); toast('اتنسخ الرابط 😍'); } catch (_) { toast(url); }
  });
  $('#logoutBtn')?.addEventListener('click', async () => {
    try { await fetch('/api/logout', { method: 'POST' }); } catch (_) {}
    location.href = '/login';
  });

  async function initApi() {
    try {
      const res = await api('/api/answers');
      const rows = await res.json();
      rows.forEach((a) => answers.set(`${a.person}|${a.item}`, a));
      updateCount();
      const stream = new EventSource('/api/stream');
      stream.onmessage = (event) => {
        let data; try { data = JSON.parse(event.data); } catch (_) { return; }
        if (!data || data.type !== 'answer' || data.client === CLIENT) return;
        answers.set(`${data.person}|${data.item}`, data);
        updateCount();
        const name = personById(data.person)?.name || data.person;
        const label = data.choice === 'yes' ? 'نعم 😄' : data.choice === 'no' ? 'لا 😅' : data.choice === 'later' ? 'لسه مش عارف 🤔' : data.choice;
        toast(`${name}: ${label}`);
        if (personById((location.hash || '').replace('#', ''))?.reports) loadReports();
      };
    } catch (_) {}
  }

  window.addEventListener('hashchange', render);
  render();
  initApi();
})();
