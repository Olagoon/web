#!/usr/bin/env node
// Generates a PBKDF2 password hash for the admin worker's ADMIN_PASSWORD_HASH
// secret. Output format: pbkdf2$<iterations>$<saltHex>$<hashHex>
//
// Usage:
//   node scripts/hash-admin-password.mjs <password>
//
// Then set it (value is NOT the plaintext password anymore):
//   npx wrangler secret put ADMIN_PASSWORD_HASH -c workers/admin-worker/wrangler.toml

const ITERATIONS = 100_000;

function hex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function main() {
  const password = process.argv[2];
  if (!password) {
    console.error('Usage: node scripts/hash-admin-password.mjs <password>');
    process.exit(1);
  }
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256)
  );
  console.log(`pbkdf2$${ITERATIONS}$${hex(salt)}$${hex(hash)}`);
  console.log('\nSet it with:');
  console.log('  npx wrangler secret put ADMIN_PASSWORD_HASH -c workers/admin-worker/wrangler.toml');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
