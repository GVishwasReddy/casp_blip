import './faq.css';

// Answers are deliberately plain. Specs are estimates; nothing here is a final commitment.
const items = [
  ['How long does the battery last?',
    'About a week of mixed use (estimated). Actual time depends on how you use CLASP. Light sleep lasts much longer.'],
  ['How do I charge it?',
    'CLASP charges over USB-C. Accessories to be confirmed.'],
  ['Does it work with iPhone and Android?',
    'CLASP connects over Bluetooth Low Energy, so it is designed for both iPhone and Android. Notification mirroring details are still in development.'],
  ['When will it ship?',
    'Ship dates are not set yet. A pre-order is a reservation, and no payment is taken now.'],
  ['Is it water resistant?',
    'Water resistance is not rated yet. Keep CLASP away from water.'],
  ['What does it cost?',
    'The pre-order price is Rs 4,999 including GST. The price may change.'],
  ['What about warranty and returns?',
    'The warranty and returns policy will be published before shipping.'],
];

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap faq">
      <div class="faq-head">
        <h2>Frequently asked questions</h2>
        <svg class="faq-blip" viewBox="0 0 120 120" aria-hidden="true">
          <rect x="4" y="4" width="112" height="112" rx="32"/>
          <path d="M38 44v14M82 44v14"/>
          <path class="f-smile" d="M46 76q14 12 28 0"/>
          <path class="f-grin" d="M42 74q18 26 36 0Z"/>
        </svg>
      </div>
      <div class="faq-list">
        ${items.map(([q, a]) => `
          <details class="faq-item" name="faq">
            <summary>${q}</summary>
            <div class="faq-a"><p>${a}</p></div>
          </details>`).join('')}
      </div>
    </div>`;
}
