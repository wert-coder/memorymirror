import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'

/**
 * Fail when the working tree contains a likely personal or device identifier.
 * Run before every commit. It scans tracked and untracked-unignored files.
 */
const root = path.resolve(import.meta.dirname, '..')
const output = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { cwd: root },
)
const files = output
  .toString('utf8')
  .split('\0')
  .filter(Boolean)
  .filter((file) => !file.startsWith('node_modules/'))
  .filter((file) => !file.startsWith('dist/'))
  .filter((file) => !file.startsWith('.screenshots/'))
  .filter((file) => !file.startsWith('.wrangler/'))
  .filter((file) => !file.endsWith('package-lock.json'))

const textExtensions = new Set([
  '.css',
  '.example',
  '.headers',
  '.html',
  '.js',
  '.json',
  '.jsonc',
  '.md',
  '.mjs',
  '.svg',
  '.ts',
  '.tsx',
  '.txt',
  '.yml',
  '.yaml',
])

const rules = [
  {
    name: 'personal home path',
    pattern: /(?:^|[^A-Za-z0-9_.-])\/(?:Users|home)\/[^/\s"'`]+/g,
    // Emscripten's generated runtime uses this fixed container account.
    allow: (value) => value.endsWith('/home/web_user'),
  },
  {
    name: 'Windows user path',
    pattern: /[A-Za-z]:\\Users\\[^\\\s"'`]+/g,
  },
  {
    name: 'machine temp path',
    pattern: /\/(?:private\/)?var\/folders\/[^\s"'`]+/g,
  },
  {
    name: 'email address',
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    allow: (value) => value.endsWith('@users.noreply.github.com'),
  },
  {
    name: 'MAC address',
    pattern: /\b(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}\b/g,
  },
  {
    name: 'public IP address',
    pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
    allow: (value) =>
      value === '127.0.0.1' ||
      value === '0.0.0.0' ||
      value.startsWith('192.0.2.') ||
      value.startsWith('198.51.100.') ||
      value.startsWith('203.0.113.'),
  },
  {
    name: 'link-local or unique-local IPv6',
    // Assembled at runtime so this guard does not flag its own source.
    pattern: new RegExp(
      `\\b(?:${['fe80', 'fc[0-9a-f]{2}', 'fd[0-9a-f]{2}'].join('|')}):[0-9a-f:]*`,
      'gi',
    ),
  },
]

const findings = []

for (const file of files) {
  const absolute = path.join(root, file)
  let data
  try {
    if (statSync(absolute).size > 2_000_000) continue
    data = readFileSync(absolute)
  } catch {
    continue
  }

  const extension = path.extname(file).toLowerCase()
  const isText = textExtensions.has(extension) || file.endsWith('.dev.vars.example')
  if (!isText) {
    // A binary can still leak a path in metadata. Check only for the clearest
    // offline identifiers; compressed bytes are not a reliable text stream.
    const binaryText = data.toString('latin1')
    for (const pattern of [/\/Users\/[^/\s"'`]+/g, /\/home\/[^/\s"'`]+/g]) {
      if (pattern.test(binaryText)) {
        findings.push({ file, line: 1, rule: 'personal path in binary metadata' })
      }
    }
    if (extension === '.jpg' || extension === '.jpeg') {
      if (binaryText.includes('Exif\0\0')) {
        findings.push({ file, line: 1, rule: 'JPEG carries EXIF metadata' })
      }
    }
    continue
  }

  const lines = data.toString('utf8').split(/\r?\n/)
  for (const [index, line] of lines.entries()) {
    for (const rule of rules) {
      rule.pattern.lastIndex = 0
      for (const match of line.matchAll(rule.pattern)) {
        const value = match[0]
        if (rule.allow?.(value)) continue
        findings.push({ file, line: index + 1, rule: rule.name })
      }
    }
  }
}

if (findings.length) {
  console.error('Potential personal or device-identifying data found:')
  for (const finding of findings) {
    console.error(`- ${finding.file}:${finding.line} (${finding.rule})`)
  }
  console.error('\nRemove or replace it, then rerun `npm run check:pii`.')
  process.exitCode = 1
} else {
  console.log('No personal paths, emails, MAC addresses, or public IPs found.')
}
