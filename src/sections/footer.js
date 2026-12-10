import './footer.css';

const COLUMNS = [
  ['Product', [['Overview', '#pip'], ['Specifications', '#explode'], ['Colors', '#colors'], ['Pre-order', '#preorder']]],
  ['Support', [['FAQ', '#faq'], ['Contact', 'mailto:legal@clasp.example']]],
  ['Legal', [['Privacy', '/legal/privacy.html'], ['Terms', '/legal/terms.html'], ['Shipping and returns', '/legal/shipping-returns.html']]],
];

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap footer__inner">
      <nav class="footer__cols" aria-label="Footer">
        ${COLUMNS.map(([title, links]) => `
          <div>
            <h3 class="footer__head">${title}</h3>
            <ul>${links.map(([t, h]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul>
          </div>`).join('')}
      </nav>
      <div class="footer__rule"></div>
      <p class="footer__note">CLASP is an independent product. Specifications are estimates and may change before shipping.</p>
      <p class="footer__copy">&copy; 2026 CLASP</p>
    </div>`;
}
