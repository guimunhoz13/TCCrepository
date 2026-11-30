import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../.env.observability', import.meta.url));
try {
  writeFileSync(file, [
    `DB_PASSWORD=${randomBytes(24).toString('hex')}`,
    `SECRET_KEY=${randomBytes(48).toString('hex')}`,
    `GF_SECURITY_ADMIN_PASSWORD=${randomBytes(24).toString('hex')}`,
    'ALERT_EMAIL_TO=alertas@lexnexo.local',
    'GF_SMTP_HOST=mailpit:1025',
    'GF_SMTP_FROM_ADDRESS=grafana@lexnexo.local',
    '',
  ].join('\n'), { flag: 'wx', mode: 0o600 });
  console.log('Criado .env.observability com segredos locais. Não versione esse arquivo.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('.env.observability já existe; valores preservados.');
}
