import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe, it} from 'node:test';
import {setTimeout as sleep} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

const entrypoint = fileURLToPath(new URL('../index.ts', import.meta.url));

describe('Startup', () => {
  /*
   * The real entrypoint in its own process, held past the point of listening:
   * the default metrics collectors run on timers, so a throw in one kills an
   * app that had already logged a clean start.
   */
  it('is still running a second after it starts listening', async () => {
    // The app logs to a relative `logs/`, so this keeps them out of the repo.
    const cwd = await mkdtemp(join(tmpdir(), 'osmexport-startup-'));
    const child = spawn(process.execPath, [entrypoint], {
      cwd,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: '0',
        METRICS_ENABLED: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const exited = once(child, 'close');
    let output = '';
    const listening = new Promise<void>((resolve) => {
      child.stdout.on('data', (chunk: Buffer) => {
        output += chunk.toString();
        if (output.includes('OSMExport listening')) {
          resolve();
        }
      });
    });
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });

    try {
      await Promise.race([
        listening,
        exited,
        sleep(15_000, null, {ref: false}),
      ]);
      assert.match(output, /OSMExport listening/);
      await Promise.race([exited, sleep(1_000)]);
      assert.equal(child.exitCode, null, output);
    } finally {
      child.kill('SIGKILL');
      await exited;
      await rm(cwd, {recursive: true, force: true});
    }
  });
});
