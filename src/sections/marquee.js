import './marquee.css';

const WORDS = ['HAPPY', 'SLEEPY', 'ALERT', 'DIZZY', 'PET ME'];
const run = () => WORDS.map((w) => `<span>${w}</span><i>&bull;</i>`).join('');

export default function mount(el) {
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="mq-track"><div class="mq-run">${run()}</div><div class="mq-run mq-dup">${run()}</div></div>`;
}
