#!/usr/bin/env node
import { readFile, readdir, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csv } from '../scripts/skill-runtime.mjs';
import { discover, slugPattern, validateConfig, valueAt } from '../scripts/skill-eval-config.mjs';

const root = fileURLToPath(new URL('./', import.meta.url));
const required = ['SKILL.md', 'scripts/run.mjs', 'references/hosts.md', 'eval/eval.json'];
const securityPatterns = [
  ['destructive shell or filesystem action', /\b(?:rm\s+-[A-Za-z]*[rf][A-Za-z]*\s|(?:sudo|mkfs(?:\.\w+)?|shred)\s+\S|git\s+(?:push|reset\s+--hard|clean\s+-[A-Za-z]*f)|chmod\s+(?:777|a\+w)|(?:drop|truncate)\s+(?:table|database)\b)|\b(?:rm|rmSync|unlink|unlinkSync|rmdir|rmdirSync)\s*\(/i],
  ['storefront, marketing or remote write', /\b(?:wrangler\s+(?:deploy|d1\s+execute[^\n]*--remote)|shopify\s+(?:theme\s+push|app\s+deploy)|(?:product|customer|inventory|order|discount|collection|fulfillment|draftOrder|metafield)(?:[A-Z]\w*?)?(?:Create|Update|Delete|Set|Adjust|Cancel|Activate|Deactivate)\w*\s*\(|method\s*:\s*['"`](?:POST|PUT|PATCH|DELETE)['"`](?=\W|$)|action\s*=\s*['"`](?:\/cart\/(?:add|update|clear|change)|https?:)|\/cart\/(?:add|update|clear|change)\.js\b)/i],
  ['credential access, capture or export', /\b(?:process\.env|Deno\.env|dotenv|localStorage|sessionStorage|document\.cookie)\b|\b(?:printenv|export)\s+(?:[\w_]*(?:TOKEN|SECRET|API_KEY|PASSWORD|CREDENTIAL)[\w_]*|\$\{?\w+)|\b(?:curl|wget)\b[^\n]*\$(?:\{)?[\w_]*(?:TOKEN|SECRET|KEY|PASSWORD)|\b(?:shpat|shpca|shpss|sk_live|sk_test|sk-proj)[_-][a-z0-9_-]{12,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i],
  ['network or subprocess access from a skill', /(?:\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|execSync|spawnSync)\s*\(|\b(?:from|import\s*\()\s*['"`](?:node:)?(?:child_process|https?|net|tls|dgram)['"`]|\b(?:curl|wget|scp|ssh)\s+(?:https?:\/\/|-)|\b(?:iframe|script)\b[^>\n]*\bsrc\s*=\s*['"`]https?:\/\/)/i],
];
const scannable = /\.(?:md|[cm]?[jt]s|json|jsonld|csv|tsv|html|liquid|py|sh|ya?ml|txt)$/i;

function frontmatter(markdown) {
  const block = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  if (!block) throw new Error('SKILL.md must begin with YAML frontmatter');
  const fields = new Map();
  const lines = block.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^(name|description):\s*(.*)$/);
    if (!match) continue;
    const [, key, raw] = match;
    if (fields.has(key)) throw new Error('Duplicate frontmatter field: ' + key);
    let value = raw.trim();
    if (/^[>|][+-]?$/.test(value)) {
      const parts = [];
      while (/^\s+\S/.test(lines[i + 1] ?? '')) parts.push(lines[++i].trim());
      value = parts.join(value.startsWith('>') ? ' ' : '\n');
    } else if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    fields.set(key, value);
  }
  return fields;
}

async function regular(path) {
  const info = await lstat(path);
  if (!info.isFile() || !info.size) throw new Error('Expected a nonempty regular file: ' + path);
  return readFile(path, 'utf8');
}

async function scan(dir, relative = '') {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const name = join(relative, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Symlinks are not allowed: ' + name);
    if (entry.isDirectory()) await scan(path, name);
    else if (entry.isFile() && scannable.test(entry.name)) {
      const content = await readFile(path, 'utf8');
      for (const [type, regex] of securityPatterns) {
        if (regex.test(content)) throw new Error(type + ' in ' + name);
      }
    }
  }
}

const entries = await readdir(root, { withFileTypes: true });
const slugs = discover(entries);
let passed = 0;
for (const slug of slugs) {
  try {
    if (!slugPattern.test(slug)) throw new Error('Invalid Skill directory slug');
    const dir = join(root, slug);
    const [markdown, , , spec] = await Promise.all(required.map(file => regular(join(dir, file))));
    const fields = frontmatter(markdown);
    if (fields.get('name') !== slug) throw new Error('Frontmatter name must match its directory');
    const description = fields.get('description');
    if (!description || [...description].length > 300) throw new Error('Frontmatter description must be 1–300 characters');
    const config = validateConfig(JSON.parse(spec), slug);
    const sample = await regular(join(dir, config.input.file));
    const records = config.input.file.endsWith('.json') ? valueAt(JSON.parse(sample), config.input.records)
      : csv(sample, [], config.input.file.endsWith('.tsv') ? '\t' : ',');
    if (!Array.isArray(records) || records.length < config.input.minimumRecords
        || records.some(record => !record || typeof record !== 'object' || Array.isArray(record))) {
      throw new Error('Sample must contain at least ' + config.input.minimumRecords + ' object records');
    }
    const prompt = join(dir, 'references', 'sidekick-prompt.md');
    const promptInfo = await lstat(prompt).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
    if (config.sidekickSupported) {
      const text = await regular(prompt);
      if (!/prompt-only/i.test(text) || !/read-only|只读/i.test(text) || !/no local scripts/i.test(text)) {
        throw new Error('Sidekick Prompt Edition must specify Prompt-only, No local scripts and read-only');
      }
      const placeholders = text.match(/\{\{.*?\}\}/g) ?? [];
      if (placeholders.some(value => !/^\{\{[a-z][a-z0-9_]*\}\}$/.test(value))) throw new Error('Invalid Sidekick placeholder');
    } else if (promptInfo) throw new Error('Local Agent only Skills must exclude a Sidekick prompt');
    await scan(dir);
    console.log('PASS ' + slug + ' · ' + records.length + ' sample records · ' + (config.sidekickSupported ? 'Sidekick Prompt Edition' : 'Local Agent only'));
    passed++;
  } catch (error) {
    console.error('FAIL ' + slug + ' · ' + error.message);
  }
}
if (!slugs.length || entries.some(entry => entry.isSymbolicLink())) process.exitCode = 1;
console.log(passed + '/' + slugs.length + ' Skills passed validation.');
if (passed !== slugs.length) process.exitCode = 1;
