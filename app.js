/* عيلتنا — عرض صور بسيط، خمس صور لكل واحد. */
(() => {
  'use strict';

  const PEOPLE = [
    {
      id: 'tarek', name: 'طارق', tag: 'بابا', emoji: '😄', accent: '#e09a5b', dark: '#241813',
      photos: [
        ['ضحكة تملأ البيت 😁'], ['لمّة مع الولد 🤩'], ['وشّك الحلو 😄'], ['ماما في عناق الخضرة 😊'], ['جنب الماما 💚'],
      ],
      prompts: ['يومك تمام؟', 'محتاج حاجة؟'],
    },
    {
      id: 'adham', name: 'ادهم', tag: 'الابن', emoji: '⚽😄', accent: '#4f9d86', dark: '#10231d',
      photos: [
        ['لمسة شباب 😎'], ['قعدة وابتسامة 😌'], ['جنب المويّة 🌊'], ['سهرة مع بابا 🤩'], ['لمّ الشمل كله 🥰'],
      ],
      prompts: ['صليت اليوم؟', 'مواعيد بكرة؟'],
    },
    {
      id: 'iman', name: 'ايمان', tag: 'ماما', emoji: '😍', accent: '#c9798d', dark: '#2a1620',
      photos: [
        ['قلب البيت 😍'], ['لمّة الناس 😄'], ['قعدة حب 😊'], ['الصورة اللي بتجمعنا 🥰'], ['سهرة حلوة 🌙'],
      ],
      prompts: ['قلبك عامل إيه؟', 'محتاجة مساعدة؟'],
    },
    {
      id: 'salma', name: 'سلمى', tag: 'الملكة 👑', emoji: '😘', accent: '#b98bd2', dark: '#20162b',
      photos: [
        ['ضيوف صغير 🐱'], ['ابتسامة تكسر القلب 😁'], ['وردة زيّك 🌹'], ['بريشة فنان 🎨'], ['الملكة 👑😘'],
      ],
      prompts: ['دروس النهاردة؟', 'المدرسة تمام؟'],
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
  let apiOk = false;
  const answers = new Map();

  const $ = (s, root = document) => root.querySelector(s);
  const app = $('#app');
  const personById = (id) => PEOPLE.find((p) => p.id === id);
  const photoPath = (p, i) => `photos/${p.id}-${i + 1}.jpg`;

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(picks)); } catch (_) { /* لا بأس */ }
  }

  function updateCount() {
    const badge = $('#answerCount');
    if (!badge) return;
    badge.textContent = String(answers.size);
    badge.hidden = answers.size === 0;
  }

  async function postAnswer(key, choice) {
    if (!apiOk) return;
    const split = key.indexOf('-');
    const person = key.slice(0, split);
    const item = key.slice(split + 1);
    try {
      await fetch('/api/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ person, item, choice, client: CLIENT }),
      });
    } catch (_) { /* لو الخادم مش متاح، الإجابة تفضل محلية */ }
  }

  function initApi() {
    fetch('/api/answers', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((rows) => {
        apiOk = true;
        rows.forEach((a) => answers.set(`${a.person}|${a.item}`, a));
        updateCount();
        const stream = new EventSource('/api/stream');
        stream.onmessage = (event) => {
          let data;
          try { data = JSON.parse(event.data); } catch (_) { return; }
          if (!data || data.type !== 'answer' || data.client === CLIENT) return;
          answers.set(`${data.person}|${data.item}`, data);
          updateCount();
          const name = personById(data.person)?.name || data.person;
          const label = CHIPS.find((c) => c.key === data.choice)?.label || '';
          toast(`${name} أجاب: ${label} ${CHIPS.find((c) => c.key === data.choice)?.emoji || ''}`);
        };
      })
      .catch(() => { apiOk = false; });
  }

  function chipsHtml(key) {
    return `<div class="chips" role="group" aria-label="اختيار لطيف">
      ${CHIPS.map((c) => `<button type="button" class="chip ${picks[key] === c.key ? 'picked' : ''}"
        data-chip="${c.key}" data-key="${key}" aria-pressed="${picks[key] === c.key}"
        aria-label="${c.label}"><span>${c.emoji}</span><small>${c.label}</small></button>`).join('')}
    </div>`;
  }

  function homeHtml() {
    const collage = PEOPLE.flatMap((p) => [0, 2].map((i) => `<img src="${photoPath(p, i)}" alt="" loading="lazy">`)).join('');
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
              <a class="person-tile" href="#${p.id}" style="--accent:${p.accent}; --dark:${p.dark}; --d:${i * .12}s">
                <img src="${photoPath(p, 0)}" alt="${p.name}" loading="lazy">
                <div class="tile-shade"></div>
                <div class="tile-text"><strong>${p.name}</strong><small>${p.tag}</small></div>
                <span class="tile-emoji">${p.emoji}</span>
              </a>`).join('')}
          </div>
          <p class="footer-note">نعم 😄 · لا 😅 · لسه مش عارف 🤔 <span>هتطوّر بعدين</span></p>
        </div>
      </section>`;
  }

  function personHtml(p) {
    return `
      <section class="person" style="--accent:${p.accent}; --dark:${p.dark}">
        <div class="person-bg" aria-hidden="true"><span>😄</span><span>😝</span><span>😘</span></div>
        <div class="person-head">
          <a class="back" href="#" aria-label="رجوع"><svg class="icon"><use href="#i-arrow"></use></svg></a>
          <div class="head-copy">
            <p class="tag">صفحة ${p.tag}</p>
            <h1>${p.name} <span>${p.emoji}</span></h1>
            <p class="sub">خمس صور.. وكل صورة ليها حكاية.</p>
          </div>
        </div>
        <div class="photo-grid">
          ${p.photos.map((ph, i) => `
            <article class="photo-card ${i === 0 ? 'wide' : ''}" style="--d:${i * .13}s">
              <div class="photo-wrap"><img src="${photoPath(p, i)}" alt="${p.name} ${i + 1}" loading="${i === 0 ? 'eager' : 'lazy'}"></div>
              <p class="caption">${ph[0]}</p>
              ${chipsHtml(`${p.id}-photo-${i}`)}
            </article>`).join('')}
        </div>
        <div class="little">
          <p class="little-title">حاجات صغيرة 😉</p>
          ${p.prompts.map((q, i) => `
            <div class="little-row"><span>${q}</span>${chipsHtml(`${p.id}-ask-${i}`)}</div>`).join('')}
        </div>
        <nav class="switch" aria-label="صفحات العيلة">
          ${PEOPLE.map((pr) => `<a href="#${pr.id}" class="${pr.id === p.id ? 'on' : ''}" style="--accent:${pr.accent}">${pr.name}</a>`).join('')}
        </nav>
      </section>`;
  }

  function render() {
    const id = (location.hash || '').replace('#', '');
    const p = personById(id);
    document.title = p ? `${p.name} 😍` : 'عيلتنا 😍';
    app.innerHTML = p ? personHtml(p) : homeHtml();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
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
      postAnswer(chip.dataset.key, chip.dataset.chip);
      const bubble = document.createElement('span');
      bubble.className = 'pop';
      bubble.textContent = chip.querySelector('span').textContent;
      (row.closest('.photo-card') || row.closest('.little-row') || row).appendChild(bubble);
      setTimeout(() => bubble.remove(), 750);
      return;
    }
    if (event.target.closest('[data-home]')) {
      event.preventDefault();
      location.hash = '';
    }
  });

  $('#shareBtn').addEventListener('click', async () => {
    const url = location.href.split('#')[0];
    try { await navigator.clipboard.writeText(url); toast('اتنسخ الرابط 😍'); }
    catch (_) { toast(url); }
  });

  window.addEventListener('hashchange', render);
  render();
  initApi();
})();
