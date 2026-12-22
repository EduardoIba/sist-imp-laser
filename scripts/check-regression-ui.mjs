// Same local Playwright installation as the other browser suites.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const { chromium } = createRequire(resolve('.specs/tools/package.json'))('playwright-core');
async function run(name) {
  const login = name === 'login';
  const port = login ? 9378 : 9379;
  const server = await createServer({
    envDir: false,
    mode: 'test',
    server: { hmr: false, host: '127.0.0.1', port: login ? 5196 : 5197 },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(login ? 'https://example.invalid' : ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(login ? 'fake' : ''),
    },
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: [
        '--remote-debugging-port=' + port,
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ],
    });
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        'scripts/check-' + name + '-ui.mjs',
        server.resolvedUrls.local[0],
        'http://127.0.0.1:' + port,
      ],
      { windowsHide: true, timeout: 120000 },
    );
    console.log(stdout);
  } catch (error) {
    console.error(name, error.stderr || error.message);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    await server.close();
  }
}
for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['login', 'import'])
  await run(name);
