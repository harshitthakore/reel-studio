import { execFile } from 'node:child_process';

/** Run a program with an argument array (no shell, so user text is never interpreted). */
export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { maxBuffer: 16 * 1024 * 1024, windowsHide: true, ...options }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${command} failed: ${(stderr || err.message).trim().slice(-800)}`));
      else resolve(stdout);
    });
  });
}
