// Regenerates the AUTO block of CONTEXT.md from git and the repo, so the facts in it cannot go stale.
//   node tools/update-context.mjs           rewrite the block
//   node tools/update-context.mjs --check   exit 1 if the block is out of date (does not write)
// Only the block between the AUTO markers is touched. Everything else in CONTEXT.md is written by hand.
// Never put secrets, keys, hosts or email addresses here: this file is public.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url), top = new URL('../../', import.meta.url); // website/, and the repo that holds it
const read = (p, from = root) => readFileSync(new URL(p, from), 'utf8').replace(/\r\n/g, '\n');
const git = (...args) => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

const BEGIN = '<!-- BEGIN AUTO (written by website/tools/update-context.mjs; do not edit by hand) -->';
const END = '<!-- END AUTO -->';

// Commit facts describe the last commit, not the working tree, so the block stays stable between commits.
const head = git('log', '-1', '--format=%h %s');
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const date = git('log', '-1', '--format=%cs');
const remotes = git('remote').split('\n').filter(Boolean).map((r) => {
  const ref = `${r}/${branch}`;
  if (!git('rev-parse', '--verify', '--quiet', ref)) return `- \`${r}\`: no \`${branch}\` branch known locally (run \`git fetch ${r}\`)`;
  const [ahead, behind] = git('rev-list', '--left-right', '--count', `HEAD...${ref}`).split(/\s+/);
  const state = ahead === '0' && behind === '0' ? 'in sync' : `ahead ${ahead}, behind ${behind}`;
  return `- \`${r}\` (${git('remote', 'get-url', r).replace(/^https?:\/\//, '').replace(/\.git$/, '')}): ${state} as of the last fetch`;
});
const recent = git('log', '-10', '--format=- `%h` %cs %s').split('\n').filter(Boolean);

const pkg = JSON.parse(read('package.json'));
const scripts = Object.entries(pkg.scripts).map(([k, v]) => `- \`npm run ${k}\`: \`${v.length > 90 ? v.slice(0, 87) + '...' : v}\``);
const deps = Object.keys({ ...pkg.dependencies });
const sections = [...read('index.html').matchAll(/<section id="([a-z-]+)"/g)].map((m) => m[1]);
const sectionFiles = readdirSync(new URL('src/sections/', root)).filter((f) => f.endsWith('.js')).map((f) => f.replace('.js', '')).sort(); // sorted: Linux does not list files alphabetically
const tests = readdirSync(new URL('tests/', root)).filter((f) => /\.(m?js)$/.test(f) && !f.startsWith('_')).sort();
const envNames = [...read('.env.example').matchAll(/^([A-Z_]+)=/gm)].map((m) => m[1]);
const ci = existsSync(new URL('.github/workflows/ci.yml', top)) ? [...read('.github/workflows/ci.yml', top).matchAll(/- run: (.+)/g)].map((m) => m[1]) : [];

const block = [
  BEGIN,
  `Generated on top of commit \`${head}\` on \`${branch}\` (${date}); refreshed automatically by the pre-commit hook, or run \`npm run context\`.`,
  '',
  '**Remotes**',
  ...remotes,
  '',
  '**Last 10 commits**',
  ...recent,
  '',
  '**Page sections** (in `website/index.html`): ' + sections.map((s) => `\`${s}\``).join(', '),
  '',
  '**Section modules** (`website/src/sections/`): ' + sectionFiles.join(', '),
  '',
  '**Runtime dependencies:** ' + deps.join(', '),
  '',
  '**npm scripts** (run in `website/`)',
  ...scripts,
  '',
  '**Test files** (`website/tests/`): ' + tests.join(', '),
  '',
  '**CI runs:** ' + (ci.map((c) => `\`${c}\``).join(', ') || 'nothing'),
  '',
  '**Environment variables** (names only, see `website/.env.example`): ' + envNames.map((n) => `\`${n}\``).join(', '),
  END,
].join('\n');

const FILE = new URL('CONTEXT.md', top);
const current = read('CONTEXT.md', top);
const a = current.indexOf(BEGIN), b = current.indexOf(END);
if (a < 0 || b < 0) { console.error('AUTO markers not found in CONTEXT.md'); process.exit(1); }
const next = current.slice(0, a) + block + current.slice(b + END.length);

if (process.argv.includes('--check')) {
  // Ignore the commit line: it changes on every commit, which is exactly what we want to allow between refreshes.
  const strip = (s) => s.replace(/Generated on top of commit .*\n/, '').replace(/\*\*Last 10 commits\*\*\n(?:- .*\n)+/, '').replace(/- `(origin|parent)`.*\n/g, '');
  if (strip(next) !== strip(current)) { console.error('CONTEXT.md auto block is out of date. Run: npm run context'); process.exit(1); }
  console.log('context: auto block is current');
} else {
  writeFileSync(FILE, next);
  console.log('CONTEXT.md auto block updated');
}
