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
