const $ = s => document.querySelector(s);
const PANELS = ['menu', 'practice', 'settings', 'paused', 'over'];

export class UI {
  constructor(on) {
    this.shown = null;
    document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { b.blur(); on(b.dataset.go); } });
    $('#news').addEventListener('click', e => { if (e.target === e.currentTarget) on('newsClose'); });
    $('#pauseBtn').addEventListener('click', e => { e.currentTarget.blur(); on('pause'); });
    $('#coachNext').addEventListener('click', e => { e.currentTarget.blur(); on('coachNext'); });
  }
  panel(id) {
    this.shown = id; $('#shade').hidden = !id;
    for (const p of PANELS) $('#' + p).hidden = p !== id;
    document.body.classList.toggle('playing', !id);
    $('#hud').hidden = id === 'menu' || id === 'practice' || id === 'over';
  }
  mode(m) { $('#board').hidden = m !== 'match'; $('#drill').hidden = m !== 'practice'; $('#coach').hidden = m !== 'tutorial'; this.call(); this.hint(''); }
  score(match) {
    for (const r of document.querySelectorAll('#board .row')) {
      r.querySelector('b').textContent = match.score[r.dataset.side]; r.classList.toggle('serving', match.server === r.dataset.side && !match.winner);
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
  over(win, score, st) {
    $('#over h2').textContent = win ? 'You win the match' : 'Rival wins the match';
    const b = document.querySelectorAll('.final b'); b[0].textContent = score.player; b[1].textContent = score.ai;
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
