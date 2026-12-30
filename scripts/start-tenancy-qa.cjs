const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const dir = path.resolve('artifacts/tenancy-qa-' + Date.now());
fs.mkdirSync(dir, { recursive: true });
if (process.env.QA_IMPORT)
  fs.copyFileSync(path.resolve('artifacts/turso/reos-current-WAL.db'), path.join(dir, 'test.db'));
const REOS_DEMO_SETUP_CODE = require('node:crypto').randomBytes(24).toString('hex');
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3003'],
  {
    cwd: path.resolve('frontend'),
    env: {
      ...process.env,
      REOS_DEMO_SETUP_CODE,
      REOS_DATA_DIR: dir,
      LANAI_OTP_ENABLED: process.env.QA_OTP ? 'true' : 'false',
      LANAI_TEST_MODE: '1',
      RESEND_API_KEY: '',
      EMAIL_FROM: '',
      TURSO_DATABASE_URL: '',
      TURSO_AUTH_TOKEN: '',
      REOS_SINGLE_FILE: process.env.QA_SPLIT
        ? ''
        : require('url').pathToFileURL(path.join(dir, 'test.db')).href,
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  },
);
console.log('Isolated QA database:', dir);
child.stdout.pipe(process.stdout);
let started = false;
child.stdout.on('data', (chunk) => {
  if (started || !chunk.toString().includes('Ready')) return;
  started = true;
  const suite = spawn(process.execPath, ['scripts/check-multi-tenancy.cjs'], {
    env: { ...process.env, REOS_DEMO_SETUP_CODE, REOS_DATA_DIR: dir },
    windowsHide: true,
    stdio: 'inherit',
  });
  suite.on('exit', (code) => {
    process.exitCode = code ?? 1;
    child.kill();
  });
});
child.on('exit', () => {
  if (!started) process.exitCode = 1;
});
