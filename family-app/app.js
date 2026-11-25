/* لَمّة — منطق النموذج التجريبي.
   كل الحالة محلية (localStorage) على هذا الجهاز فقط. */
(() => {
  'use strict';

  const D = window.LAMMA_DEMO;
  const STORE_KEY = 'lamma.demo.state.v1';
  const VERSION_KEY = 'lamma.demo.version.v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const icon = (name) => `<svg class="icon"><use href="#i-${name}"></use></svg>`;
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
  const ar = (n) => Number(n).toLocaleString('ar-EG');
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const person = (id) => D.personas.find((p) => p.id === id) || D.personas[0];
  const timeLabel = (ts) => {
    if (!ts) return '';
    const diff = Math.round((Date.now() - ts) / 60000);
    if (diff < 1) return 'الآن';
    if (diff < 60) return `منذ ${ar(diff)} دقيقة`;
    return `منذ ${ar(Math.floor(diff / 60))} ساعة`;
  };

  function freshState() {
    return {
      current: D.personas[0].id,
      answers: {},
      challenge: {},
      tasks: clone(D.tasks),
      achievements: [],
      favorites: [],
      proposal: clone(D.proposal),
    };
  }

  function loadState() {
    const base = freshState();
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return base;
      return {
        ...base,
        ...saved,
        current: D.personas.some((p) => p.id === saved.current) ? saved.current : base.current,
        answers: saved.answers && typeof saved.answers === 'object' ? saved.answers : {},
        challenge: saved.challenge && typeof saved.challenge === 'object' ? saved.challenge : {},
        tasks: Array.isArray(saved.tasks) && saved.tasks.length ? saved.tasks : base.tasks,
        achievements: Array.isArray(saved.achievements) ? saved.achievements : [],
        favorites: Array.isArray(saved.favorites) ? saved.favorites : [],
        proposal: saved.proposal && saved.proposal.title ? saved.proposal : base.proposal,
      };
    } catch (_) {
      return base;
    }
  }

  let state = loadState();
  const ui = {
    openAnswer: null,
    taskForm: false,
    proposalForm: false,
    typing: false,
    version: null,
    deferredVersion: null,
    toastTimer: null,
    updateTimer: null,
  };

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) { /* خصوصية/تخزين متوقف */ }
  }

  function showToast(message, ms = 2600) {
    const toast = $('#toast');
    clearTimeout(ui.toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.add('visible');
    ui.toastTimer = setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => { toast.hidden = true; }, 250);
    }, ms);
  }

  /* ------------------- الأشخاص ------------------- */
  function renderPersonas() {
    $('#personaStrip').innerHTML = D.personas.map((p) => `
      <button type="button" class="persona ${p.id === state.current ? 'selected' : ''}"
        style="--accent:${p.accent}; --tint:${p.tint}" data-persona="${p.id}"
        aria-pressed="${p.id === state.current}">
        <span class="persona-avatar">${icon(p.motif)}</span>
        <span class="persona-text"><strong>${esc(p.name)}</strong><small>${esc(p.role)}</small></span>
        <span class="persona-tick">${icon('check')}</span>
      </button>`).join('');
    const me = person(state.current);
    $('#personaNote').textContent = `بتشوف دلوقتي بعين «${me.name}» (${me.blurb}). التبديل ده مش تسجيل دخول، وكل اختيار بيتبقى على الجهاز ده.`;
  }

  /* ------------------- الأسئلة ------------------- */
  function visibilityLabel(v) {
    if (v === 'public') return { icon: 'eye', text: 'ظاهر للعيلة' };
    if (v === 'private') return { icon: 'eye-off', text: 'ليّا بس' };
    return { icon: 'clock', text: 'مؤجّل' };
  }

  function renderPrompts() {
    const mine = state.answers[state.current] || {};
    $('#promptGrid').innerHTML = D.prompts.map((prompt, i) => {
      const answer = mine[prompt.id];
      if (prompt.challenge) {
        const choice = state.challenge[state.current];
        return `<article class="prompt-card challenge-card" style="--i:${i}">
          <div class="prompt-top"><span class="prompt-icon">${icon(prompt.icon)}</span><span class="prompt-index">${ar(i + 1)}</span></div>
          <h3>${esc(prompt.title)}</h3><p class="prompt-hint">${esc(prompt.hint)}</p>
          <div class="choice-row">
            <button type="button" class="choice ${choice === 'in' ? 'on' : ''}" data-challenge="in" aria-pressed="${choice === 'in'}">أنا داخل</button>
            <button type="button" class="choice ${choice === 'out' ? 'on' : ''}" data-challenge="out" aria-pressed="${choice === 'out'}">لا شكرًا</button>
          </div>
          ${choice === 'in' ? '<p class="positive-note">تمام — من غير نقاط ولا ترتيب.</p>' : ''}
        </article>`;
      }
      if (ui.openAnswer === prompt.id) {
        const v = answer?.visibility || 'public';
        return `<article class="prompt-card editing" style="--i:${i}">
          <div class="prompt-top"><span class="prompt-icon">${icon(prompt.icon)}</span><span class="prompt-index">${ar(i + 1)}</span></div>
          <h3>${esc(prompt.title)}</h3>
          <label class="sr-only" for="answer-${prompt.id}">إجابتك</label>
          <textarea id="answer-${prompt.id}" maxlength="180" rows="3" placeholder="اكتب باختصار…">${esc(answer?.text || '')}</textarea>
          <fieldset class="segmented">
            <legend class="sr-only">من يرى الإجابة؟</legend>
            <label><input type="radio" name="vis-${prompt.id}" value="public" ${v === 'public' ? 'checked' : ''}><span>${icon('eye')} أظهرها</span></label>
            <label><input type="radio" name="vis-${prompt.id}" value="private" ${v === 'private' ? 'checked' : ''}><span>${icon('eye-off')} ليّا بس</span></label>
            <label><input type="radio" name="vis-${prompt.id}" value="defer" ${v === 'defer' ? 'checked' : ''}><span>${icon('clock')} أجّل</span></label>
          </fieldset>
          <div class="card-actions">
            <button type="button" class="btn btn-primary btn-mini" data-save-answer="${prompt.id}">احفظ اختياري</button>
            <button type="button" class="btn btn-quiet btn-mini" data-cancel-answer="1">إلغاء</button>
          </div>
        </article>`;
      }
      if (answer) {
        const label = visibilityLabel(answer.visibility);
        return `<article class="prompt-card answered" style="--i:${i}">
          <div class="prompt-top"><span class="prompt-icon">${icon(prompt.icon)}</span><span class="visibility-chip">${icon(label.icon)} ${label.text}</span></div>
          <h3>${esc(prompt.title)}</h3>
          <p class="answer-quote">${esc(answer.text || 'اخترت تأجيل الرد. تمام، مفيش حاجة تشرحها.')}</p>
          <button type="button" class="text-btn" data-open-answer="${prompt.id}">بدّل إجابتك ${icon('arrow')}</button>
        </article>`;
      }
      return `<article class="prompt-card" style="--i:${i}">
        <div class="prompt-top"><span class="prompt-icon">${icon(prompt.icon)}</span><span class="prompt-index">${ar(i + 1)}</span></div>
        <h3>${esc(prompt.title)}</h3><p class="prompt-hint">${esc(prompt.hint)}</p>
        <button type="button" class="btn btn-soft btn-mini" data-open-answer="${prompt.id}">اكتب إجابتك</button>
      </article>`;
    }).join('');
    renderVoiceFeed();
  }

  function renderVoiceFeed() {
    const items = [];
    Object.entries(state.answers).forEach(([pid, answers]) => {
      Object.entries(answers || {}).forEach(([qid, answer]) => {
        if (answer?.visibility !== 'public') return;
        const prompt = D.prompts.find((q) => q.id === qid);
        if (!prompt) return;
        items.push({ pid, title: prompt.title, text: answer.text, ts: answer.ts || 0 });
      });
    });
    items.sort((a, b) => b.ts - a.ts);
    $('#voiceCount').textContent = ar(items.length);
    const feed = $('#voiceFeed');
    if (!items.length) {
      feed.innerHTML = `<div class="empty-state">${icon('spark')}<p>لسه مفيش إجابات منشورة. أول كلمة تكتبها تظهر هنا لو اخترت.</p></div>`;
      return;
    }
    feed.innerHTML = items.map((item) => {
      const p = person(item.pid);
      return `<article class="feed-item" style="--accent:${p.accent}">
        <span class="feed-avatar">${esc(p.name.charAt(0))}</span>
        <div><p class="feed-meta"><strong>${esc(p.name)}</strong> · ${esc(item.title)} <span>${timeLabel(item.ts)}</span></p>
        <p class="feed-text">${esc(item.text)}</p></div>
      </article>`;
    }).join('');
  }

  /* ------------------- المهام ------------------- */
  function renderTasks() {
    const claimed = state.tasks.filter((t) => t.status === 'claimed').length;
    const done = state.tasks.filter((t) => t.status === 'done').length;
    $('#taskStats').innerHTML = `<span><strong>${ar(state.tasks.length)}</strong> مهام</span><span><strong>${ar(claimed)}</strong> متولّية</span><span><strong>${ar(done)}</strong> خلصت</span>`;

    $('#taskList').innerHTML = state.tasks.map((task) => {
      const owner = task.claimedBy ? person(task.claimedBy) : null;
      const mine = task.claimedBy === state.current;
      const statusText = task.status === 'done' ? 'خلصت' : task.status === 'claimed' ? 'متولّية' : 'مفيش صاحب';
      let actions = '';
      if (task.status === 'open') {
        actions = `<button class="btn btn-soft btn-mini" type="button" data-task="claim" data-id="${task.id}">أتولّاها</button>`;
      } else if (task.status === 'claimed' && mine) {
        actions = `<button class="btn btn-primary btn-mini" type="button" data-task="done" data-id="${task.id}">${icon('check')} خلاص، اتعملت</button>
          <button class="btn btn-quiet btn-mini" type="button" data-task="release" data-id="${task.id}">اعتذر</button>`;
      } else if (task.status === 'claimed') {
        actions = `<span class="locked-note">${icon('lock')} اتركت لصاحبها</span>`;
      } else if (mine) {
        actions = `<button class="btn btn-quiet btn-mini" type="button" data-task="reopen" data-id="${task.id}">ترجّعها للقائمة</button>`;
      } else {
        actions = `<span class="locked-note">${icon('check')} اتنفّذت</span>`;
      }
      return `<article class="task-card ${task.status}">
        <div class="task-head"><span class="task-status">${statusText}</span><span class="task-owner">${owner ? `بقيادة ${esc(owner.name)}` : 'لسه مفيش صاحب'}</span></div>
        <h3>${esc(task.title)}</h3><p class="task-note">${esc(task.note || '')}</p>
        <div class="task-actions">${actions}</div>
      </article>`;
    }).join('') || `<div class="empty-state">${icon('list')}<p>مفيش مهام دلوقتي. اترك مساحة، أو أقترح مهمة جديدة.</p></div>`;

    $('#taskForm').hidden = !ui.taskForm;
    const toggle = $('[data-action="toggle-task-form"]');
    toggle.setAttribute('aria-expanded', String(ui.taskForm));
  }

  /* ------------------- المجلس ------------------- */
  function voteInfo(v) {
    const map = {
      agree: { icon: 'check', label: 'موافق', cls: 'agree' },
      object: { icon: 'object', label: 'اعتراض / اقتراح', cls: 'object' },
      time: { icon: 'clock', label: 'أحتاج وقت', cls: 'time' },
      pass: { icon: 'pass', label: 'لا أريد المشاركة', cls: 'pass' },
    };
    return map[v] || { icon: 'clock', label: 'لم يصوّت بعد', cls: 'none' };
  }

  function councilStatus() {
    const votes = state.proposal.votes || {};
    const total = D.personas.length;
    const yes = Object.values(votes).filter((v) => v === 'agree').length;
    const no = Object.values(votes).filter((v) => v === 'object').length;
    const affected = votes[state.proposal.affected];
    if (affected === 'object') return { key: 'blocked', label: 'موقوف', text: 'صاحب العلاقة اعترض. القرار ما بيمضيش بدونه.' };
    if (no > total / 2) return { key: 'blocked', label: 'موقوف', text: 'أغلبية المعنيين اعترضت. نرجّع نتناقش.' };
    if (affected === 'agree' && yes > total / 2) return { key: 'approved', label: 'معتمد', text: `أغلبية بسيطة (${ar(yes)} من ${ar(total)}) وموافقة صريحة من المتأثر.` };
    let why = `المطلوب: أكتر من نص الأعضاء (${ar(Math.floor(total / 2) + 1)}) + موافقة المتأثر.`;
    if (affected && affected !== 'agree') why += ' المتأثر لسه ما وافقش صراحةً.';
    return { key: 'open', label: 'تحت النقاش', text: why };
  }

  function renderCouncil() {
    const p = state.proposal;
    const status = councilStatus();
    const votes = p.votes || {};
    const total = D.personas.length;
    const yes = Object.values(votes).filter((v) => v === 'agree').length;
    const affectedPerson = person(p.affected);
    const myVote = votes[state.current];
    const closed = status.key !== 'open';

    $('#councilArea').innerHTML = `
      <article class="council-card">
        <div class="council-head">
          <span class="status-badge ${status.key}">${icon(status.key === 'approved' ? 'check' : status.key === 'blocked' ? 'pass' : 'clock')} ${status.label}</span>
          <span class="council-proposer">اقتراح من ${esc(person(p.proposer || 'shady').name)} · تجريبي</span>
        </div>
        <h3>${esc(p.title)}</h3>
        <p class="council-desc">${esc(p.description)}</p>
        <div class="impact-box"><span>${icon('info')}</span><div><strong>التأثير</strong><p>${esc(p.impact)}</p></div></div>
        <div class="affected-line">اللي القرار بيمسّه: <strong style="color:${affectedPerson.accent}">${esc(affectedPerson.name)}</strong> — موافقته مطلوبة بنفسها.</div>

        <div class="vote-progress">
          <div class="progress-label"><span>الموافقات</span><strong>${ar(yes)} / ${ar(total)}</strong></div>
          <div class="progress-track"><span class="progress-fill" style="width:${Math.min(100, (yes / total) * 100)}%"></span></div>
          <p class="rule-note">${icon('info')} ${esc(status.text)}</p>
        </div>

        <div class="vote-block">
          <p class="vote-title">صوتك بصفة ${esc(person(state.current).name)}</p>
          <div class="vote-grid">
            ${[['agree', 'موافق', 'check'], ['object', 'عندي اعتراض/اقتراح', 'object'], ['time', 'أحتاج وقت', 'clock'], ['pass', 'لا أريد المشاركة', 'pass']].map(([key, label, ico]) => `
              <button type="button" class="vote-btn ${key} ${myVote === key ? 'on' : ''}" data-vote="${key}" ${closed ? 'disabled' : ''} aria-pressed="${myVote === key}">
                ${icon(ico)} <span>${label}</span>
              </button>`).join('')}
          </div>
          ${closed ? `<p class="micro-note">انتهى التصويت على الاقتراح ده. تقدر تفتح اقتراح جديد.</p>` : '<p class="micro-note">تقدر تغيّر صوتك لحد ما يتحسم القرار. «أحتاج وقت» و«لا أريد المشاركة» مش موافقة.</p>'}
        </div>

        <div class="ballot-list">
          ${D.personas.map((pr) => {
            const v = voteInfo(votes[pr.id]);
            return `<div class="ballot ${pr.id === p.affected ? 'affected' : ''}">
              <span class="ballot-avatar" style="--accent:${pr.accent}">${esc(pr.name.charAt(0))}</span>
              <span class="ballot-name">${esc(pr.name)}${pr.id === p.affected ? '<small>المتأثر</small>' : ''}</span>
              <span class="ballot-vote ${v.cls}">${icon(v.icon)} ${v.label}</span>
            </div>`;
          }).join('')}
        </div>
      </article>

      <div class="proposal-block">
        <button class="btn btn-outline full" type="button" data-action="toggle-proposal-form" aria-expanded="${ui.proposalForm}" aria-controls="proposalForm">
          ${icon('plus')} أقترح قرارًا جديدًا
        </button>
        <form id="proposalForm" class="stack-form proposal-form" ${ui.proposalForm ? '' : 'hidden'}>
          <label for="proposalTitle">القرار</label><input id="proposalTitle" maxlength="90" required placeholder="مثال: نغيّر وقت اللقاء">
          <label for="proposalDesc">الوصف</label><textarea id="proposalDesc" maxlength="220" rows="2" required placeholder="إيه الفكرة باختصار؟"></textarea>
          <label for="proposalImpact">التأثير</label><textarea id="proposalImpact" maxlength="180" rows="2" required placeholder="مين بيتأثر، وإزاي؟"></textarea>
          <label for="proposalAffected">اللي القرار بيمسّه</label>
          <select id="proposalAffected">${D.personas.map((pr) => `<option value="${pr.id}">${esc(pr.name)}</option>`).join('')}</select>
          <button class="btn btn-primary btn-mini" type="submit">ابعت الاقتراح للتصويت</button>
          <p class="micro-note">ده اقتراح تجريبي على الجهاز ده، مش إشعار لحد تاني.</p>
        </form>
      </div>`;
  }

  /* ------------------- الإنجازات والمفضلة ------------------- */
  function renderJoys() {
    const visibleAchievements = state.achievements.filter((a) => a.publish || a.owner === state.current);
    $('#achievementFeed').innerHTML = visibleAchievements.length ? visibleAchievements.slice().reverse().map((a) => {
      const p = person(a.owner);
      return `<div class="mini-item ${a.publish ? '' : 'private'}">
        ${icon(a.publish ? 'medal' : 'eye-off')}
        <div><strong>${esc(a.title)}</strong><small>${a.publish ? `${esc(p.name)} · ${timeLabel(a.ts)}` : `ليّا بس · ${timeLabel(a.ts)}`}</small></div>
      </div>`;
    }).join('') : `<div class="mini-empty">مفيش إنجاز منشور لسه. واللى يكتبه يقرّر هو لو هيظهر.</div>`;

    const visibleFavorites = state.favorites.filter((f) => f.publish || f.owner === state.current);
    $('#favoriteFeed').innerHTML = visibleFavorites.length ? visibleFavorites.slice().reverse().map((f) => {
      const p = person(f.owner);
      return `<div class="mini-item ${f.publish ? '' : 'private'}">
        ${icon(f.publish ? 'heart' : 'eye-off')}
        <div><strong>${esc(f.text)}</strong><small>${f.publish ? `${esc(p.name)} · ${timeLabel(f.ts)}` : `ليّا بس · ${timeLabel(f.ts)}`}</small></div>
      </div>`;
    }).join('') : `<div class="mini-empty">المساحة دي لكل واحد يكتب اللي بيحبه هو.</div>`;
  }

  /* ------------------- القرارات ------------------- */
  function renderDecisions() {
    $('#decisionGrid').innerHTML = D.decisions.map((d) => `
      <article class="decision-card">
        <span class="decision-icon">${icon(d.icon)}</span>
        <p class="decision-chosen">${esc(d.chosen)}</p>
        <h3>${esc(d.title)}</h3>
        <p>${esc(d.body)}</p>
      </article>`).join('');
    $('#infoDecisions').innerHTML = D.decisions.map((d) => `
      <div class="info-row"><span class="info-row-icon">${icon(d.icon)}</span><div>
        <h3>${esc(d.title)} <em>${esc(d.chosen)}</em></h3><p>${esc(d.body)}</p>
      </div></div>`).join('');
  }

  function renderAll() {
    renderPersonas();
    renderPrompts();
    renderTasks();
    renderCouncil();
    renderJoys();
    renderDecisions();
    $('#urlHint').textContent = location.href.split('#')[0];
  }

  /* ------------------- المشاركة والتنقّل ------------------- */
  function pageUrl() { return location.href.split('#')[0]; }

  async function copyLink() {
    const url = pageUrl();
    try {
      await navigator.clipboard.writeText(url);
      showToast('اتنسخ الرابط. ابعته بإيدك على واتساب.');
    } catch (_) {
      const tmp = document.createElement('textarea');
      tmp.value = url;
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { /* تجاهل */ }
      tmp.remove();
      showToast(ok ? 'اتنسخ الرابط. ابعته بإيدك على واتساب.' : `انسخ الرابط من هنا: ${url}`);
    }
  }

  function shareWhatsApp() {
    const text = `جايك رابط لمّة، بيتنا اللي بيجمعنا:${pageUrl()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    showToast('فاتح واتساب. الإرسال بقرار منك.');
  }

  function navigate(id) {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $$('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.goto === id));
  }

  function openInfo() {
    $('#infoSheet').hidden = false;
    document.body.classList.add('sheet-open');
    $('.sheet-close').focus();
  }

  function closeInfo() {
    $('#infoSheet').hidden = true;
    document.body.classList.remove('sheet-open');
  }

  /* ------------------- الأحداث ------------------- */
  document.addEventListener('click', (event) => {
    const target = event.target.closest('button, [data-action]');
    if (!target) return;

    if (target.dataset.goto) { navigate(target.dataset.goto); return; }
    if (target.dataset.persona) {
      state.current = target.dataset.persona;
      ui.openAnswer = null;
      save(); renderAll();
      showToast(`بقت تشوف بعين ${person(state.current).name} — معاينة تجريبية.`);
      return;
    }
    if (target.dataset.openAnswer) {
      ui.openAnswer = target.dataset.openAnswer;
      renderPrompts();
      $(`#answer-${ui.openAnswer}`)?.focus();
      return;
    }
    if (target.dataset.cancelAnswer !== undefined) { ui.openAnswer = null; renderPrompts(); return; }
    if (target.dataset.saveAnswer) {
      const id = target.dataset.saveAnswer;
      const textarea = $(`#answer-${id}`);
      const visibility = $(`input[name="vis-${id}"]:checked`)?.value || 'public';
      if (!state.answers[state.current]) state.answers[state.current] = {};
      if (visibility === 'defer') {
        delete state.answers[state.current][id];
        state.answers[state.current][id] = { text: '', visibility: 'defer', ts: Date.now() };
        showToast('اتأجّل الرد. مفيش أي إحراج.');
      } else {
        const text = (textarea?.value || '').trim();
        if (!text) { textarea?.focus(); showToast('اكتب كلمة أو اختار تأجيل الرد.'); return; }
        state.answers[state.current][id] = { text, visibility, ts: Date.now() };
        showToast(visibility === 'public' ? 'اتحفظ وظهر في لَمّة.' : 'اتحفظ وفضل خاص بيك.');
      }
      ui.openAnswer = null;
      save(); renderPrompts();
      return;
    }
    if (target.dataset.challenge) {
      state.challenge[state.current] = target.dataset.challenge;
      save(); renderPrompts();
      showToast(target.dataset.challenge === 'in' ? 'تمام — من غير نقاط.' : 'تمام، في وقت تاني.');
      return;
    }
    if (target.dataset.task) {
      const task = state.tasks.find((t) => t.id === target.dataset.id);
      if (!task) return;
      const action = target.dataset.task;
      if (action === 'claim' && task.status === 'open') {
        task.status = 'claimed'; task.claimedBy = state.current;
        showToast('اتولّيت المهمة باختيارك. تقدر تعتذر في أي وقت.');
      } else if (action === 'done' && task.claimedBy === state.current) {
        task.status = 'done'; showToast('عملتها؟ تسلم الأيادي.');
      } else if (action === 'release' && task.claimedBy === state.current) {
        task.status = 'open'; task.claimedBy = null; showToast('اعتذرت بكل راحة. المهمة رجعت للقائمة.');
      } else if (action === 'reopen' && task.claimedBy === state.current) {
        task.status = 'open'; task.claimedBy = null; showToast('رجعت للقائمة.');
      }
      save(); renderTasks();
      return;
    }
    if (target.dataset.vote) {
      if (councilStatus().key !== 'open') return;
      state.proposal.votes = state.proposal.votes || {};
      state.proposal.votes[state.current] = target.dataset.vote;
      save(); renderCouncil();
      showToast('اتسجّل صوتك على الجهاز ده.');
      return;
    }
    const action = target.dataset.action;
    if (!action) return;
    switch (action) {
      case 'share': copyLink(); break;
      case 'copy': copyLink(); break;
      case 'whatsapp': shareWhatsApp(); break;
      case 'open-info': openInfo(); break;
      case 'close-info': closeInfo(); break;
      case 'toggle-task-form': ui.taskForm = !ui.taskForm; renderTasks(); break;
      case 'toggle-proposal-form': ui.proposalForm = !ui.proposalForm; renderCouncil(); break;
      case 'reset':
        if (window.confirm('هتمسح كل الإجابات والملاحظات التجريبية على الجهاز ده وترجع للأصل. متابعة؟')) {
          state = freshState(); ui.openAnswer = null; ui.taskForm = false; ui.proposalForm = false;
          save(); renderAll(); showToast('رجعنا لأول التجربة.');
        }
        break;
      default: break;
    }
  });

  $('#infoSheet').addEventListener('click', (event) => {
    if (event.target.id === 'infoSheet') closeInfo();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#infoSheet').hidden) closeInfo();
  });

  document.addEventListener('focusin', (event) => {
    ui.typing = !!event.target.closest('input, textarea, select');
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => { ui.typing = !!document.activeElement?.closest('input, textarea, select'); }, 0);
  });

  $('#taskForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#taskTitle');
    const title = input.value.trim();
    if (!title) return;
    state.tasks.push({ id: uid('t'), title, note: 'مهمة مقترحة — لسه مفيش صاحب', status: 'open', claimedBy: null });
    input.value = '';
    ui.taskForm = false;
    save(); renderTasks();
    showToast('اتضافت بلا صاحب. اللي يختار يتولّاها.');
  });

  $('#achievementForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#achievementTitle');
    const title = input.value.trim();
    if (!title) return;
    const publish = $('#achievementPublish').checked;
    state.achievements.push({ id: uid('a'), owner: state.current, title, publish, ts: Date.now() });
    input.value = ''; $('#achievementPublish').checked = false;
    save(); renderJoys();
    showToast(publish ? 'فرحة كبيرة — القرار كان قرارك.' : 'اتحفظ وفضل خاص بيك.');
  });

  $('#favoriteForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#favoriteText');
    const text = input.value.trim();
    if (!text) return;
    const publish = $('#favoritePublish').checked;
    state.favorites.push({ id: uid('f'), owner: state.current, text, publish, ts: Date.now() });
    input.value = ''; $('#favoritePublish').checked = false;
    save(); renderJoys();
    showToast(publish ? 'اتضافت للزاوية.' : 'اتحفظت وليّا بس.');
  });

  document.addEventListener('submit', (event) => {
    if (event.target.id !== 'proposalForm') return;
    event.preventDefault();
    const title = $('#proposalTitle').value.trim();
    const description = $('#proposalDesc').value.trim();
    const impact = $('#proposalImpact').value.trim();
    const affected = $('#proposalAffected').value;
    if (!title || !description || !impact) return;
    state.proposal = {
      id: uid('p'), title, description, impact, affected,
      proposer: state.current, votes: {},
    };
    ui.proposalForm = false;
    save(); renderCouncil();
    showToast('الاقتراح افتح للتصويت على الجهاز ده.');
    $('#council').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* تنقّل ومرآة علوية */
  let scrollQueued = false;
  window.addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      $('#topbar').classList.toggle('scrolled', window.scrollY > 48);
      scrollQueued = false;
    });
  }, { passive: true });

  /* ------------------- تنبيه النسخة الجديدة -------------------
     فحص ملف إصدار خفيف، لا مزامنة لحظية ولا حفظ بين الأجهزة. */
  function showUpdateNotice(info) {
    const old = $('#versionToast');
    if (old) old.remove();
    clearInterval(ui.updateTimer);

    const toast = document.createElement('div');
    toast.id = 'versionToast';
    toast.className = 'version-toast';
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <div class="version-top"><span class="version-badge">${icon('refresh')}</span><div><strong>وصلت نسخة جديدة</strong><p></p></div></div>
      <p class="version-count" aria-live="polite"></p>
      <div class="version-actions">
        <button type="button" class="btn btn-primary btn-mini" data-update="now">حدّث الآن</button>
        <button type="button" class="btn btn-quiet btn-mini" data-update="later">بعدين</button>
      </div>`;
    $('.version-top p', toast).textContent = info.note || 'فتحنا حاجات جديدة في لَمّة.';
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('visible'));

    let left = 8;
    const counter = $('.version-count', toast);
    const tick = () => {
      if (ui.typing) { counter.textContent = 'هنتظر لحد ما تخلص الكتابة…'; return; }
      counter.textContent = `هتحدّث الصفحة تلقائيًا خلال ${ar(left)} ثوانٍ`;
      if (left <= 0) { clearInterval(ui.updateTimer); location.reload(); }
      left -= 1;
    };
    tick();
    ui.updateTimer = setInterval(tick, 1000);

    toast.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-update]');
      if (!btn) return;
      clearInterval(ui.updateTimer);
      if (btn.dataset.update === 'now') location.reload();
      else {
        toast.remove();
        showToast('تمام. الجديد هيظهر لما تفتح الرابط تاني.');
      }
    });
  }

  async function checkVersion() {
    try {
      const response = await fetch('version.json', { cache: 'no-store' });
      if (!response.ok) return;
      const info = await response.json();
      if (!info.version) return;
      const stored = localStorage.getItem(VERSION_KEY);
      if (!stored) {
        localStorage.setItem(VERSION_KEY, info.version);
        ui.version = info.version;
        return;
      }
      if (!ui.version) ui.version = stored;
      if (info.version !== ui.version && info.version !== ui.deferredVersion) {
        ui.version = info.version;
        ui.deferredVersion = info.version;
        localStorage.setItem(VERSION_KEY, info.version);
        showUpdateNotice(info);
      }
    } catch (_) {
      // بدون اتصال: الصفحة تفضل شغالة بالنسخة اللي عندها.
    }
  }

  renderAll();
  checkVersion();
  setInterval(checkVersion, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
})();
