const $ = s => document.querySelector(s);
const PANELS = ['menu', 'rival', 'practice', 'settings', 'paused', 'over'];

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
    tap($('#skip'), 'skip'); tap($('#pauseBtn'), 'pause'); tap($('#coachNext'), 'coachNext');
  }
  panel(id) {
    this.shown = id; $('#shade').hidden = !id;
    for (const p of PANELS) $('#' + p).hidden = p !== id;
    document.body.classList.toggle('playing', !id);
    $('#hud').hidden = id === 'menu' || id === 'rival' || id === 'practice' || id === 'over';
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
  level(l) { for (const b of document.querySelectorAll('.levels button')) b.classList.toggle('primary', b.dataset.go === l); }
  over(win, { score, sets, past, stats: st }, level) {
    const many = past.length > 1, top = many ? sets : score, last = $('.setline');
    last.hidden = !many; last.textContent = 'Sets: ' + past.map(p => `${p.player} – ${p.ai}`).join(',  ');
    $('#over h2').textContent = win ? `You beat the ${level} rival` : `The ${level} rival wins`;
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
    for (const [name, key, of] of [['length', 'length', v => v], ['replay', 'replay', v => v === 'on']]) {
      for (const r of document.querySelectorAll(`input[name=${name}]`)) {
        r.checked = of(r.value) === settings[key]; r.addEventListener('change', () => { settings[key] = of(r.value); changed(key); });
      }
    }
    for (const r of document.querySelectorAll('input[name=hand]')) r.addEventListener('change', () => { settings.hand = +r.value; changed('hand'); });
  }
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
