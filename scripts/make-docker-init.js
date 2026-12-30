/** Regenerate docker/init.sql from schema.sql (drops DB/user creation lines). */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const lines = fs.readFileSync(path.join(root, 'schema.sql'), 'utf8').split(/\r?\n/);
const skip = /^\s*(CREATE DATABASE|USE |CREATE USER|GRANT |FLUSH PRIVILEGES|-- Change this password)/i;
const body = lines.filter((l) => !skip.test(l)).join('\n').trimStart();
const header = '-- Auto-generated from schema.sql by scripts/make-docker-init.js\n'
  + '-- Database, user and password are created by docker-compose.yml environment variables.\n\n';
fs.mkdirSync(path.join(root, 'docker'), { recursive: true });
fs.writeFileSync(path.join(root, 'docker', 'init.sql'), header + body, 'utf8');
console.log('[make-docker-init] docker/init.sql regenerated');
