// Runs on `npm install` (prepare script): points git at .githooks so the CONTEXT.md refresh runs on every commit.
// Does nothing outside a git checkout and never fails the install.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

try {
  if (existsSync(new URL('../../.git', import.meta.url))) {
    execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: new URL('../../', import.meta.url), stdio: 'ignore' });
  }
} catch { /* not a git checkout, or git missing: skip */ }
