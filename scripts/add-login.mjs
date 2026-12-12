#!/usr/bin/env node
// Add or update a login in the local Agent Autofill vault, reading the password
// from stdin so it never appears in a process argument list or in chat.
//
//   'THE-PASSWORD' | node scripts/add-login.mjs github --url https://github.com --user you@example.com
//
// --totp-stdin: feed the password first, then the base32 / otpauth:// TOTP secret
// on the next line.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { create } from '../src/vaults/env.js';
import { HOME, POLICY_PATH } from '../src/paths.js';

const args = process.argv.slice(2);
const name = args[0];
const flag = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!name || name.startsWith('--')) {
  console.error("usage: 'PASSWORD' | node scripts/add-login.mjs <name> --url <url> --user <username> [--totp-stdin]");
  process.exit(2);
}

function vaultConfig() {
  const fallback = { prefix: 'AGENT_AUTOFILL_', vault_file: path.join(HOME, 'vault.json') };
  try {
    const policy = YAML.parse(fs.readFileSync(POLICY_PATH, 'utf8'));
    const vaultName = policy.default_vault || Object.keys(policy.vaults || {})[0];
    const cfg = policy.vaults?.[vaultName];
    if (cfg?.type === 'env') {
      return { prefix: cfg.prefix || fallback.prefix, vault_file: cfg.vault_file || fallback.vault_file };
    }
  } catch {}
  return fallback;
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', async () => {
  const [password, totp] = input.replace(/\r\n/g, '\n').split('\n');
  if (!password) {
    console.error('no password on stdin');
    process.exit(2);
  }
  const url = flag('url');
  const username = flag('user') || '';
  const wantTotp = args.includes('--totp-stdin');
  const v = create(vaultConfig());
  const existing = await v.find(name);
  if (existing) {
    await v.saveField({ create: false, item_type: 'login', item: existing.id, field_kind: 'username', value: username, overwrite: true });
    await v.saveField({ create: false, item_type: 'login', item: existing.id, field_kind: 'password', value: password, overwrite: true });
    if (wantTotp && totp) await v.saveField({ create: false, item_type: 'login', item: existing.id, field_kind: 'totp', value: totp.trim(), overwrite: true });
    console.log(`updated ${name} (${existing.id})`);
    return;
  }
  const created = await v.createLogin({ name, username, password, uris: url ? [url] : [], notes: '' });
  if (wantTotp && totp) await v.saveField({ create: false, item_type: 'login', item: created.id, field_kind: 'totp', value: totp.trim(), overwrite: true });
  console.log(`added ${name} (${created.id})`);
});
