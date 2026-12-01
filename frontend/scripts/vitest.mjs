// Runs Vitest with an upper-case Windows drive letter. Started from "f:\..." (VS Code and
// Git Bash terminals often do this), Vitest loads itself twice under two path spellings and
// every suite fails with "Vitest failed to find the current suite". No-op on macOS/Linux.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const upperDrive = (p) => p.replace(/^[a-z]:/, (d) => d.toUpperCase());
const bin = upperDrive(path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs'));
const cwd = upperDrive(process.cwd());

const { status } = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(status ?? 1);
