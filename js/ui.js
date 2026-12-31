const $ = s => document.querySelector(s);
const PANELS = ['menu', 'play', 'ai', 'learn', 'rival', 'practice', 'ladder', 'settings', 'paused', 'friend', 'locker', 'waiting', 'over'];

export class UI {
  constructor(on) {
    this.shown = null;
    document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { b.blur(); on(b.dataset.go); } });
    $('#news').addEventListener('click', e => { if (e.target === e.currentTarget) on('newsClose'); });
    // While the other thumb is on the screen a phone sends no click, so a finger acts on lifting.
    const tap = (b, cmd) => {
      let at = -1e9;
      b.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { at = e.timeStamp; b.blur(); on(cmd); } });
      b.addEventListener('click', e => { if (e.timeStamp - at > 700) { b.blur(); on(cmd); } });
    };
    tap($('#skip'), 'skip'); tap($('#pauseBtn'), 'pause'); tap($('#vs'), 'vsSkip'); tap($('#coachNext'), 'coachNext');
  }
  panel(id) {
    this.shown = id; $('#shade').dataset.panel = id || ''; $('#shade').hidden = !id || id === 'vs';
    for (const p of PANELS) $('#' + p).hidden = p !== id;
    document.body.classList.toggle('playing', !id);
    $('#hud').hidden = !!id && !['settings', 'paused', 'waiting'].includes(id);
  }
  controls(touch, hand) {
    const c = document.body.classList; c.toggle('touch', !!touch); c.toggle('lefty', hand < 0);
    const [a, b] = hand > 0 ? ['Left', 'Right'] : ['Right', 'Left'], row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, key = k => `<kbd>${k}</kbd>`;
    $('#sensName').textContent = touch ? 'Swipe sensitivity' : 'Mouse sensitivity';
    $('.keys').innerHTML = touch ? row(`${a} thumb`, 'Move') + row(`${b} thumb`, 'Paddle and swing')
      : row([...'WASD'].map(key).join(''), 'Move') + row('Mouse', 'Paddle and swing') + row(key('Esc'), 'Pause');
  }
  thumbs(t, size) {
    const s = t.stick, el = $('#stick'); el.classList.toggle('on', !!s);
    el.style.transform = s ? `translate(${s.x - el.offsetLeft - el.offsetWidth / 2}px, ${s.y - el.offsetTop - el.offsetHeight / 2}px)` : '';
    el.firstElementChild.style.transform = `translate(${t.move.x * size}px, ${t.move.z * size}px)`;
    $('#swipe').classList.toggle('on', !!t.aim);
  }
  mode(m) { $('#board').hidden = m !== 'match'; $('#drill').hidden = m !== 'practice'; $('#coach').hidden = m !== 'tutorial'; this.call(); this.hint(''); }
  replay(on) { document.body.classList.toggle('replaying', on); $('#replay').hidden = !on; if (on) { this.call(); this.hint(''); } }
  score(match) {
    $('#board').classList.toggle('sets', match.best > 1);
    for (const r of document.querySelectorAll('#board .row')) {
      r.querySelector('em').textContent = match.sets[r.dataset.side]; r.querySelector('b').textContent = match.score[r.dataset.side]; r.classList.toggle('serving', match.server === r.dataset.side && !match.winner);
    }
  }
  call(title, sub = '', tone = '', secs = 2.1) {
    const c = $('#call'); clearTimeout(this.ct);
    if (!title) { c.className = ''; return; }
    c.querySelector('strong').textContent = title; c.querySelector('span').textContent = sub; c.className = 'on ' + tone;
    this.ct = setTimeout(() => { c.className = tone; }, secs * 1000);
  }
  hint(t) { if (this.ht !== t) { this.ht = t; $('#hint').textContent = t; } }
  drill(st, last) {
    $('#drill').innerHTML = [[`${st.good}/${st.balls}`, 'In'], [st.streak, 'Streak'], [st.best, 'Best'], [last ? Math.round(last * 3.6) : '–', 'km/h']].map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  }
  coach(i, n, title, text, prog, next) {
    const c = $('#coach'); c.querySelector('.steps').innerHTML = Array.from({ length: n }, (_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('');
    c.querySelector('h3').textContent = title; c.querySelector('p').textContent = text; c.querySelector('em').textContent = prog; $('#coachNext').textContent = next;
  }
  // The level played last stands out.
  level(l) { for (const b of document.querySelectorAll('#rival .levels button')) b.classList.toggle('primary', b.dataset.go === l); }
  // state: 'setup', 'connecting', 'hosting' (with the code) or 'joining'. text is what is going on.
  friend(state, text = '', code = '', invited = false) {
    $('[data-go=friendHost]').classList.toggle('primary', !invited); $('[data-go=friendJoin]').classList.toggle('primary', invited);
    const f = $('#friend'); f.querySelector('.setup').hidden = state !== 'setup'; f.querySelector('.wait').hidden = state !== 'hosting';
    f.querySelector('.say').textContent = text; f.querySelector('.code').textContent = code; $('#friendBack').textContent = state === 'setup' ? 'Back' : 'Cancel';
    $('#friendBack').dataset.go = state === 'setup' ? 'play' : 'friend';
  }
  duel(on) { $('#restart').hidden = on; $('#paused [data-go=menu]').textContent = on ? 'Leave the match' : 'Main menu'; }
  waiting(name) { $('#waiting h2').textContent = `${name} paused`; }
  // On the end screen of a match with a friend.
  rematch(label, note, off) { const b = $('#over .primary'); b.textContent = label; b.disabled = off; const n = $('#over .note'); n.hidden = !note; n.textContent = note || ''; }
  // Your player. lists: { shirt: [{ id, name, css }], pattern, racket: [{ id, name, src, lock }], hat }.
  locker(lists, outfit, pick) {
    const p = $('#locker'), rail = p.querySelector('.rail');
    this.tab ||= 'shirt';
    const item = (k, o) => `<button type="button" class="${k}" data-kind="${k}" data-id="${o.id}" aria-pressed="${outfit[k] === o.id}" ${o.lock ? 'disabled' : ''}>${o.css ? `<i style="background:${o.css}"></i>` : ''}${o.src ? `<img src="${o.src}" alt="">` : ''}<span>${o.name}</span>${o.lock ? `<small>Beat ${o.lock}</small>` : ''}</button>`;
    const group = k => `<div class="pick ${k}s">${lists[k].map(o => item(k, o)).join('')}</div>`;
    const draw = () => {
      for (const b of p.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === this.tab);
      rail.innerHTML = this.tab === 'shirt' ? group('shirt') + group('pattern') : group(this.tab); rail.scrollTop = 0;
    };
    p.querySelector('.tabs').onclick = e => { const t = e.target.closest('[data-tab]'); if (t) { this.tab = t.dataset.tab; draw(); } };
    rail.onclick = e => {
      const b = e.target.closest('[data-kind]'); if (!b) return;
      outfit[b.dataset.kind] = b.dataset.id; pick(outfit);
      for (const o of rail.querySelectorAll(`[data-kind=${b.dataset.kind}]`)) o.setAttribute('aria-pressed', o === b);
    };
    draw();
  }
  // Names on the scoreboard and on the end screen.
  foe(name) { for (const e of document.querySelectorAll('.foe-name')) e.textContent = name; }
  climb(n, of) { $('#climb').textContent = n >= of ? 'You beat every boss' : `Climb the boss ladder. ${n} of ${of} beaten`; }
  // The ladder: beaten rivals, the one to play now, and the ones still locked.
  ladder(rivals, beaten, pics) {
    $('#ladder p').textContent = beaten >= rivals.length ? 'You beat them all. Play anyone again.' : 'Beat a rival to unlock the next one.';
    $('.rungs').innerHTML = rivals.map((r, i) => {
      const state = i < beaten ? 'beaten' : i === beaten ? 'now' : 'locked';
      return `<button type="button" class="${state}" data-go="boss${i}" style="--c:${r.color};--i:${i}" ${state === 'locked' ? 'disabled' : ''}>
        <span class="pic"><img src="${pics[i]}" alt=""></span><span class="who"><small>${i + 1}. ${r.title}</small><b>${r.name}</b>
        <span>${state === 'locked' ? `Beat ${rivals[i - 1].name} first` : r.style}</span><em>${{ beaten: 'Beaten', now: 'Play', locked: 'Locked' }[state]}<i>${r.sets > 1 ? `Best of ${r.sets}` : '1 set'}</i></em></span></button>`;
    }).join('');
  }
  // Two players meet: { you, foe: { name, tag, line, pic, color }, match }. Fits any two, online ones too.
  // Calls back on impact and once when it starts to leave; vsEnd() ends it early.
  vs({ you, foe, match }, hit, done) {
    const v = $('#vs'); this.vsStop();
    for (const [side, p] of [['.you', you], ['.foe', foe]]) {
      const e = v.querySelector(side); e.style.setProperty('--c', p.color); e.querySelector('img').src = p.pic;
      e.querySelector('small').textContent = p.tag; const b = e.querySelector('strong'); b.textContent = p.name; b.classList.toggle('long', p.name.length > 7); e.querySelector('.bar span').textContent = p.line;
    }
    v.querySelector('.match').textContent = match;
    v.querySelector('.sparks').innerHTML = Array.from({ length: 22 }, () => { const a = Math.random() * Math.PI * 2, d = 16 + Math.random() * 40; return `<i style="--x:${(Math.cos(a) * d).toFixed(1)}vmax;--y:${(Math.sin(a) * d).toFixed(1)}vmax;--s:${(2 + Math.random() * 5).toFixed(1)}px;--t:${(0.7 + Math.random() * 1.1).toFixed(2)}s"></i>`; }).join('');
    v.className = ''; v.hidden = false; void v.offsetWidth; v.className = 'on';
    this.vsDone = done; this.vt = [setTimeout(hit, 620), setTimeout(() => this.vsEnd(), 4000)];
  }
  vsEnd() {
    const f = this.vsDone; if (!f) return;
    this.vsStop(); $('#vs').hidden = false; $('#vs').className = 'on out'; this.vt = [setTimeout(() => this.vsStop(), 520)]; f();
  }
  vsStop() { for (const t of this.vt || []) clearTimeout(t); this.vt = []; this.vsDone = null; $('#vs').hidden = true; }
  // end: { title, note, go, label, ladder } says what the buttons offer.
  over(win, { score, sets, past, stats: st }, end) {
    const many = past.length > 1, top = many ? sets : score, last = $('.setline');
    last.hidden = !many; last.textContent = 'Sets: ' + past.map(p => `${p.player} – ${p.ai}`).join(',  ');
    $('#over h2').textContent = end.title; const note = $('#over .note'); note.hidden = !end.note; note.textContent = end.note || '';
    const go = $('#over .primary'); go.disabled = false; go.dataset.go = end.go; go.textContent = end.label; $('#over [data-go=ladder]').hidden = !end.ladder;
    const b = document.querySelectorAll('.final b'); b[0].textContent = top.player; b[1].textContent = top.ai;
    $('.stats').innerHTML = [['Rallies', st.rallies], ['Longest rally', `${st.longest} hits`], ['Fastest shot', `${Math.round(st.top * 3.6)} km/h`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }
  bindSettings(settings, changed) {
    const s = $('#sens'), v = $('#vol');
    const show = () => { $('#sensOut').textContent = settings.sens.toFixed(2) + '×'; $('#volOut').textContent = Math.round(settings.volume * 100) + '%'; };
    s.value = settings.sens; v.value = settings.volume; $(`input[name=hand][value="${settings.hand}"]`).checked = true; show();
    s.addEventListener('input', () => { settings.sens = +s.value; show(); changed('sens'); });
    v.addEventListener('input', () => { settings.volume = +v.value; show(); changed('volume'); });
    v.addEventListener('change', () => changed('volumeDone'));
    const h = $('#head'), eyes = () => { $('#headOut').textContent = Math.round(settings.head * 100) + '%'; h.disabled = settings.look === 'off'; $('#headRow').classList.toggle('dim', h.disabled); };
    h.value = settings.head; $(`input[name=look][value="${settings.look}"]`).checked = true; eyes();
    h.addEventListener('input', () => { settings.head = +h.value; eyes(); changed('look'); });
    for (const r of document.querySelectorAll('input[name=look]')) r.addEventListener('change', () => { settings.look = r.value; eyes(); changed('look'); });
    for (const [name, key, of] of [['length', 'length', v => v], ['flength', 'length', v => v], ['replay', 'replay', v => v === 'on']]) {
      for (const r of document.querySelectorAll(`input[name=${name}]`)) {
        r.checked = of(r.value) === settings[key]; r.addEventListener('change', () => { settings[key] = of(r.value); changed(key); });
      }
    }
    for (const r of document.querySelectorAll('input[name=hand]')) r.addEventListener('change', () => { settings.hand = +r.value; changed('hand'); });
  }
  lengths(v) { for (const r of document.querySelectorAll('input[name=length], input[name=flength]')) r.checked = r.value === v; }
  // The popup over the menu. It stays put until the player closes it.
  news(list) {
    const n = $('#news'), open = !!(list && list.length);
    n.hidden = !open; $('#shade').inert = open;
    if (!open) return;
    n.querySelector('.list').innerHTML = list.map(u => `<h3>${u.date}</h3><ul>${u.items.map(([t, s]) => `<li><b>${t}</b><span>${s}</span></li>`).join('')}</ul>`).join('');
    n.querySelector('.card').scrollTop = 0; n.querySelector('button').focus({ preventScroll: true, focusVisible: false });
  }
  get newsOpen() { return !$('#news').hidden; }
  practiceOptions() { return { type: $('input[name=type]:checked').value, pace: +$('input[name=pace]:checked').value }; }
  booted() { const b = $('#boot'); b.classList.add('done'); setTimeout(() => b.remove(), 600); }
  failed(msg) { const b = $('#boot'); if (b) b.textContent = msg; }
}
