import './explode.css';

// Buyer-facing facts only: no internals (chip, sensor, cell capacity, parts). See RULES.md.
const SPECS = [
  ['Screen', '1.69″', 'color, 240x280'],
  ['Battery', '~1 week', 'estimated, per charge'],
  ['Phone link', 'Bluetooth', 'low energy'],
  ['Charging', 'USB-C', ''],
  ['Size', '48 × 38 mm', 'estimated'],
  ['Weight', '30 g', 'estimated'],
];

export default function mount(el) {
  el.setAttribute('aria-labelledby', 'explode-title');
  el.innerHTML = `
    <div class="explode-wrap">
      <div class="explode-copy">
        <h2 id="explode-title">Specifications</h2>
        <dl class="explode-specs">${SPECS.map(([k, v, note]) => `<div><dt>${k}</dt><dd><b>${v}</b>${note ? `<span>${note}</span>` : ''}</dd></div>`).join('')}</dl>
        <p class="explode-note">Final specifications may change before shipping.</p>
      </div>
    </div>`;
}
