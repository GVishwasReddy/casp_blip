// Intro option B, "Blip wakes up": eyes open, look around, smile, then an iris closes to reveal the page.
// Pick it with ?intro=pip (remembered); ?intro=count brings back the 0-100 count. Plays once per tab session unless ?intro is in the URL.
import './intro-pip.css';

export default function introPip(done) {
  const root = document.documentElement;
  document.getElementById('loader')?.remove();
  let seen = false;
  try { seen = sessionStorage.getItem('clasp-seen-pip') === '1'; sessionStorage.setItem('clasp-seen-pip', '1'); } catch {}
  if (seen && !new URLSearchParams(location.search).has('intro')) return done();

  const el = document.createElement('div');
  el.id = 'intro-pip';
  el.setAttribute('aria-hidden', 'true');
  const dots = ['#FFC83D', '#3DDC97', '#4CB8FF', '#FF7AB6', '#FFC83D', '#4CB8FF', '#3DDC97', '#FF7AB6'].map((c, i) => `<i class="ip-dot" style="--a:${i * 45 + 20}deg;--c:${c}"></i>`).join('');
  const word = [...'CLASP'].map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('');
  el.innerHTML = `<div class="ip-wrap">${dots}<div class="ip-screen"><i class="ip-eye"><b></b></i><i class="ip-eye"><b></b></i><span class="ip-mouth"></span></div></div><p class="ip-hi" aria-hidden="true">${word}</p>`;
  root.classList.add('intro-lock');
  document.body.appendChild(el);

  const after = (ms, fn) => setTimeout(fn, ms);
  let finished = false;
  const out = () => {
    if (finished) return;
    finished = true;
    el.classList.add('out');
    after(520, done);
    after(1000, () => { el.remove(); root.classList.remove('intro-lock'); });
  };
  after(200, () => el.classList.add('on')); after(650, () => el.classList.add('awake')); after(1000, () => el.classList.add('look')); after(1750, () => el.classList.add('blink')); after(2000, () => el.classList.add('smile')); after(3000, out);
  el.addEventListener('click', out);
  addEventListener('keydown', out, { once: true });
}
