#!/usr/bin/env node
// Local development on any machine (macOS, Linux, Windows). Needs only Node, no make or bash.
//   node scripts/dev.mjs setup    check tools, create .env, install dependencies
//   node scripts/dev.mjs doctor   only check tools
//   node scripts/dev.mjs up | down | logs | ps
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');
const compose = 'docker compose -f docker-compose.yml -f docker-compose.dev.yml';

// Commands are constant strings; the shell is what finds npm.cmd on Windows.
function run(command, cwd = root) {
  console.log(`\n> ${command}`);
  const { status } = spawnSync(command, { cwd, shell: true, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}

function output(command) {
  const r = spawnSync(command, { cwd: root, shell: true, encoding: 'utf8' });
  return r.status === 0 ? `${r.stdout}${r.stderr}`.trim() : null;
}

function doctor() {
  const tools = [
    { name: 'Node', command: 'node --version', min: [22, 0], required: true },
    { name: 'Go', command: 'go version', min: [1, 25], required: true },
    { name: 'Docker Compose', command: 'docker compose version --short', min: [2, 24], required: true },
    { name: 'JDK (mobile only)', command: 'java -version', min: [17, 0], required: false },
  ];
  let ok = true;
  for (const { name, command, min, required } of tools) {
    const version = output(command)?.match(/(\d+)\.(\d+)[\w.+-]*/);
    const good = version && (+version[1] > min[0] || (+version[1] === min[0] && +version[2] >= min[1]));
    if (!good && required) ok = false;
    const mark = good ? 'ok  ' : required ? 'FAIL' : 'warn';
    console.log(`${mark} ${name}: ${version?.[0] ?? 'not found'} (need ${min.join('.')}+)`);
  }
  if (output('docker info') === null) console.log('warn Docker is not running: start it before "up"');
  return ok;
}

function createEnv() {
  if (existsSync(envFile)) {
    console.log('ok   .env already exists, left unchanged');
    return;
  }
  // Git worktrees share the Docker volumes of the main checkout, so they need the same passwords.
  const gitDir = output('git rev-parse --path-format=absolute --git-common-dir');
  const mainEnv = gitDir && join(dirname(gitDir), '.env');
  if (mainEnv && existsSync(mainEnv)) {
    copyFileSync(mainEnv, envFile);
    console.log('ok   .env copied from the main checkout');
    return;
  }
  let env = readFileSync(join(root, '.env.example'), 'utf8');
  for (const key of ['POSTGRES_PASSWORD', 'JWT_SECRET', 'SERVICE_TOKEN', 'ADMIN_PASSWORD']) {
    env = env.replace(new RegExp(`^${key}=\\S*`, 'm'), `${key}=${randomBytes(24).toString('hex')}`);
  }
  writeFileSync(envFile, env, { mode: 0o600 });
  console.log('ok   .env created with random secrets (admin login: ADMIN_EMAIL / ADMIN_PASSWORD in it)');
  // Postgres sets its password only when the volume is first created.
  if (output('docker info') === null || output('docker volume inspect erkek_pgdata') !== null) {
    console.log(
      'warn If this machine already has an erkek database volume, it keeps its old password:\n' +
        '     put that password into POSTGRES_PASSWORD in .env, or the API will not connect.',
    );
  }
}

function setup() {
  if (!doctor()) {
    console.error('\nInstall the tools marked FAIL and run setup again.');
    process.exit(1);
  }
  createEnv();
  run('npm ci --no-audit --no-fund', join(root, 'web'));
  run('go mod download', join(root, 'services', 'api'));
  run('go mod download', join(root, 'services', 'bot'));
  console.log('\nReady. Start the stack: node scripts/dev.mjs up');
}

const commands = {
  setup,
  doctor: () => process.exit(doctor() ? 0 : 1),
  up: () => {
    createEnv();
    run(`${compose} up -d --build`);
    console.log('\nSite https://localhost | Admin https://admin.localhost | Mail http://localhost:8025');
  },
  down: () => run(`${compose} down`),
  logs: () => run(`${compose} logs -f --tail=100`),
  ps: () => run(`${compose} ps`),
};

const command = commands[process.argv[2]];
if (!command) {
  console.error(`Usage: node scripts/dev.mjs ${Object.keys(commands).join(' | ')}`);
  process.exit(1);
}
command();
