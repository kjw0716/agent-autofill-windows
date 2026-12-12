// Runs the Bitwarden CLI (`bw`). Normally bw is a native binary, but tests and
// unusual installs point `bw_bin` at a Node script or a .cmd/.bat wrapper, which
// Windows cannot exec directly: a script goes through `node`, a batch file through
// `cmd.exe`. Keeping the rule in one place keeps argument lists identical otherwise.
import { execFile, spawn } from 'node:child_process';

const IS_WIN = process.platform === 'win32';
const SCRIPT = /\.(mjs|cjs|js)$/i;
const BATCH = /\.(cmd|bat)$/i;

export function bwArgv(bw, args) {
  if (SCRIPT.test(bw)) return { file: process.execPath, args: [bw, ...args], shell: false };
  if (IS_WIN && BATCH.test(bw)) return { file: bw, args, shell: true };
  return { file: bw, args, shell: false };
}

// execFile that accepts a script or batch wrapper as `bw`. Resolves {stdout, stderr};
// rejects with an Error carrying stdout/stderr, like promisify(execFile).
export function bwExecFile(bw, args, opts = {}) {
  const { file, args: full, shell } = bwArgv(bw, args);
  return new Promise((resolve, reject) => {
    execFile(file, full, { ...opts, shell }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

export function bwSpawn(bw, args, opts = {}) {
  const { file, args: full, shell } = bwArgv(bw, args);
  return spawn(file, full, { ...opts, shell });
}
