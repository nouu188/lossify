#!/usr/bin/env node
// Known security problems in the packages both apps use, asked from the npm registry.
// Only package names and versions are sent: `yarn audit` would also send the name of the project.
// Usage: node scripts/check-advisories.mjs   -> exit 1 when a package that runs in production has a high or critical one
import { readFileSync } from 'node:fs';

const REGISTRY = 'https://registry.npmjs.org/-/npm/v1/security/advisories/bulk';
const SEVERE = ['high', 'critical'];
const read = (file) =>
  readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

/** yarn.lock as "name@range" -> { name, version, needs: ["name@range"] }. */
function parseLock(text) {
  const entries = new Map();
  for (const block of text.split(/\n{2,}/)) {
    const [head, ...lines] = block
      .split('\n')
      .filter((line) => line && !line.startsWith('#'));
    if (!head) continue;
    const field = (name) =>
      lines.find((line) => line.startsWith(`  ${name} `))?.match(/"(.+)"/)?.[1];
    // Something that is not from the public registry has a name nobody else should see.
    if (!/^https:\/\/registry\.(npmjs|yarnpkg)\./.test(field('resolved') ?? ''))
      continue;
    const keys = head
      .replace(/:$/, '')
      .split(', ')
      .map((key) => key.replaceAll('"', ''));
    const entry = {
      name: keys[0].replace(/^.+@npm:/, '').replace(/(?<=.)@.*$/, ''),
      version: field('version'),
      needs: lines
        .filter((line) => line.startsWith('    '))
        .map((line) => line.trim().replaceAll('"', '').replace(' ', '@')),
    };
    for (const key of keys) entries.set(key, entry);
  }
  return entries;
}

/** Everything these packages bring with them, themselves included. */
function reachable(lock, packages = {}) {
  const found = new Set();
  const queue = Object.entries(packages).map(
    ([name, range]) => `${name}@${range}`,
  );
  for (const key of queue) {
    const entry = lock.get(key);
    if (!entry || found.has(entry)) continue;
    found.add(entry);
    queue.push(...entry.needs);
  }
  return found;
}

/** The registry does not say which version it means, so each question has one version of a package. */
async function ask(entries) {
  const rounds = [];
  for (const { name, version } of entries) {
    if (rounds.some((round) => round[name]?.[0] === version)) continue;
    const free = rounds.find((round) => !(name in round));
    if (free) free[name] = [version];
    else rounds.push({ [name]: [version] });
  }
  const found = [];
  for (const round of rounds) {
    const response = await fetch(REGISTRY, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(round),
    });
    if (!response.ok)
      throw new Error(`The registry answered ${response.status}`);
    for (const [name, advisories] of Object.entries(await response.json()))
      for (const { severity, title, url } of advisories)
        found.push({ name, version: round[name][0], severity, title, url });
  }
  return found;
}

let severe = 0;
for (const app of ['backend', 'frontend']) {
  const lock = parseLock(read(`${app}/yarn.lock`));
  const { dependencies, devDependencies } = JSON.parse(
    read(`${app}/package.json`),
  );
  const production = reachable(lock, dependencies);
  const development = reachable(lock, devDependencies).difference(production);
  for (const [kind, entries] of Object.entries({ production, development })) {
    const advisories = await ask(entries);
    console.log(
      `\n${app}, ${kind}: ${entries.size} packages, ${advisories.length} advisories`,
    );
    for (const { name, version, severity, title, url } of advisories)
      console.log(
        `  ${severity.padEnd(8)} ${name}@${version}  ${title}  ${url}`,
      );
    if (kind === 'production')
      severe += advisories.filter(({ severity }) =>
        SEVERE.includes(severity),
      ).length;
  }
}
if (severe > 0) {
  console.log(
    `\n${severe} high or critical in packages that run in production.`,
  );
  process.exitCode = 1;
}
