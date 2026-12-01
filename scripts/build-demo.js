/**
 * scripts/build-demo.js   (`npm run build:demo`)
 * ----------------------------------------------------------------------------
 * Builds dist/demo.html: ONE self-contained file showing the checkout with
 * sample data and no server or database. Handy for showing the team the flow.
 *
 * PSEUDOCODE
 *   read client/html/index.html
 *   replace each <link>/<script src> with the file's contents inlined
 *       (Bootstrap + icon font come from node_modules; icon font as base64)
 *   inject window.RALTHERIN_DEMO = { associates, products (images as data URIs), taxRate }
 *       → api.js sees this and answers from memory instead of the server
 *   preload three items so the preview opens on a realistic cart
 *   write dist/demo.html
 *
 * dist/ is in .gitignore: it's a build output, regenerate it any time.
 * ----------------------------------------------------------------------------
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const nm = (p) => path.join(root, 'node_modules', p);

// ---- Sample data -------------------------------------------------------------------
const associates = ['Maya Thompson', 'Jordan Ellis', 'Priya Nair', 'Luis Ortega', 'Hannah Brooks', 'Devon Carter']
  .map((name, i) => ({ _id: 'a' + (i + 1), name }));

const products = [
  ['0081594905', 'Glen Plaid Brushed Wool Wide-Leg Pant', 'Brown/Tan Multi', '00', 17250, 0.06, 'pant'],
  ['0081697922', 'Glen Plaid Wool Twill Vest', 'Brown/Tan Multi', '0', 11250, 0.06, 'vest'],
  ['0081501611', 'Double-Faced Long Wool Coat', 'Midnight Merlot Melange', 'S', 34900, 0.08, 'coat'],
  ['0081422210', 'Cable-Knit Cashmere Sweater', 'Cream', 'M', 29800, 0.07, 'sweater'],
  ['0081330018', 'Silk Button-Front Blouse', 'Ivory', 'S', 14800, 0.05, 'blouse'],
  ['0081501288', 'Leather Riding Boot', 'Dark Brown', '8', 39500, 0.08, 'boot'],
  ['0081045077', 'Leather Belt', 'Cognac', 'One Size', 6800, 0.10, 'belt'],
  ['0081045090', 'Wool-Cashmere Scarf', 'Camel', 'One Size', 9800, 0.10, 'scarf'],
].map(([style, name, color, size, priceCents, commissionRate, image], i) => ({
  _id: 'p' + (i + 1), sku: style, style, name, color, size, priceCents, commissionRate,
  imageUrl: 'data:image/svg+xml;base64,' + Buffer.from(read(`client/images/products/${image}.svg`)).toString('base64'),
}));

// ---- Inline assets -----------------------------------------------------------------
const iconFont = fs.readFileSync(nm('bootstrap-icons/font/fonts/bootstrap-icons.woff2')).toString('base64');
const iconCss = fs.readFileSync(nm('bootstrap-icons/font/bootstrap-icons.min.css'), 'utf8')
  .replace(/src:url\([^;]*;/, `src:url(data:font/woff2;base64,${iconFont}) format("woff2");`);
const bootstrapCss = fs.readFileSync(nm('bootstrap/dist/css/bootstrap.min.css'), 'utf8').replace(/\/\*# sourceMappingURL=.*?\*\//, '');
const bootstrapJs = fs.readFileSync(nm('bootstrap/dist/js/bootstrap.bundle.min.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*$/m, '');

const style = (css) => `<style>\n${css}\n</style>`;
const script = (js) => `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`;
const demoData = JSON.stringify({ associates, products, taxRate: 0.0825 }).replace(/</g, '\\u003c');

const swaps = [
  ['<link rel="stylesheet" href="/vendor/bootstrap/css/bootstrap.min.css">', style(bootstrapCss)],
  ['<link rel="stylesheet" href="/vendor/bootstrap-icons/bootstrap-icons.min.css">', style(iconCss)],
  ['<link rel="stylesheet" href="/css/theme.css">', style(read('client/css/theme.css'))],
  ['<link rel="stylesheet" href="/css/checkout.css">', style(read('client/css/checkout.css'))],
  ['<script src="/vendor/bootstrap/js/bootstrap.bundle.min.js"></script>', script(bootstrapJs)],
  ['<script src="/js/commission.js"></script>', script(read('shared/commission.js'))],
  ['<script src="/js/utils.js"></script>', script(read('client/js/utils.js'))],
  ['<script src="/js/api.js"></script>', `<script>window.RALTHERIN_DEMO = ${demoData};</script>\n${script(read('client/js/api.js'))}`],
  ['<script src="/js/checkout.js"></script>', script(read('client/js/checkout.js'))],
  ['<title>Raltherin Checkout</title>', '<title>Raltherin Checkout Preview</title>'],
  ['<h1 class="topbar-title flex-grow-1 text-truncate mb-0" id="pageTitle">Checkout</h1>',
   '<h1 class="topbar-title flex-grow-1 text-truncate mb-0" id="pageTitle">Checkout <small class="text-body-secondary fw-normal">· preview, sample data</small></h1>'],
];

let html = read('client/html/index.html');
for (const [from, to] of swaps) {
  if (!html.includes(from)) throw new Error(`build-demo: could not find ${from}`);
  html = html.split(from).join(to);
}
// The preview has no server, so hide the reports link and sign-out button.
html = html.replace('id="reportsLink"', 'id="reportsLink" hidden').replace('id="signOutBtn"', 'id="signOutBtn" hidden');

// Preload the three items from the mock-up.
html = html.replace('</body>', `<script>
  window.addEventListener('load', () => setTimeout(() => {
    const s = document.getElementById('productSearch');
    ['0081594905', '0081697922', '0081501611'].reduce((p, code) => p.then(() => {
      s.value = code; s.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      return new Promise((r) => setTimeout(r, 250));
    }), Promise.resolve());
  }, 200));
</script>
</body>`);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'demo.html'), html);
console.log(`Wrote dist/demo.html (${Math.round(html.length / 1024)} KB)`);
