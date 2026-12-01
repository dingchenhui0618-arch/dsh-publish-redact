// What counts as "publishing", and which text this gate can actually see.
//
// A tool-call gate is not an egress firewall: it can only judge the strings,
// files and repository pages reachable from the call. This module makes that
// boundary explicit instead of pretending the plugin sees every outbound byte.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

export const SHELL_TOOLS = new Set(['pwsh', 'bash', 'shell', 'powershell', 'cmd', 'exec', 'terminal'])

export const TEXT_EXTENSIONS = new Set([
  '.md', '.markdown', '.mdx', '.html', '.htm', '.txt', '.json', '.csv', '.tsv',
  '.yaml', '.yml', '.xml', '.svg', '.rst', '.adoc', '.tex',
])

// Publish intent for a tool name. Kept deliberately narrow: "post" is too
// common, "export" is included because it is literally the direction this
// plugin exists to gate.
export const PUBLISH_TOOL = /(?:^|[-_.])(publish|release|deploy|export|upload|ship)(?:$|[-_.])/i

// Shell publish intent. Anchored to a command position so an echo or a commit
// message that merely contains "git push" does not trigger a scan.
export const PUBLISH_COMMAND = new RegExp(
  [
    '(?:^|[;&|]\\s*)(?:sudo\\s+)?(?:',
    'git\\s+(?:-C\\s+(?:"[^"]*"|\'[^\']*\'|\\S+)\\s+)?push',
    '|gh\\s+(?:repo\\s+create|release\\s+create|release\\s+upload|pr\\s+create|gist\\s+create)',
    '|(?:npm|pnpm|yarn)\\s+publish',
    '|cargo\\s+publish',
    '|(?:twine|pip)\\s+upload',
    '|docker\\s+push',
    '|(?:vercel|netlify|wrangler|firebase|fly|railway)\\s+(?:deploy|up|--prod)',
    '|(?:aws\\s+s3|az\\s+storage\\s+blob|gcloud\\s+storage|ossutil|coscli)\\s+(?:cp|sync|upload)',
    '|scp\\s+|rsync\\s+|sftp\\s+put\\s+|ftp\\s+put\\s+|rclone\\s+(?:copy|sync)',
    '|curl\\s+[^\\n]*(?:-T\\b|--upload-file|-F\\b|--form)',
    '|wget\\s+[^\\n]*--post-file',
    ')',
  ].join(''),
  'i',
)

const CONTENT_KEYS = /^(?:text|content|body|html|markdown|md|notes?|message|page|draft|copy|description|abstract|summary|excerpt)$/i
const PATH_KEYS = /^(?:file|file_path|files|path|paths|source|src|dir|directory|input|output|notes_file|notes_path)$/i

const MAX_FILE_BYTES = 512 * 1024
const MAX_FILES = 10
const MAX_INLINE_STRINGS = 30
const MAX_INLINE_CHARS = 256 * 1024
const MAX_TOTAL_CHARS = 2 * 1024 * 1024
const SKIP_DIRS = new Set(['node_modules', '.git', '.pnpm', 'dist', 'build', 'coverage', '.next', '.tmp', 'vendor'])
const CASE_INSENSITIVE_FS = process.platform === 'win32'

function pathKey(path) {
  const resolved = resolve(path)
  return CASE_INSENSITIVE_FS ? resolved.toLowerCase() : resolved
}

export function isPublishTool(name) {
  return typeof name === 'string' && name.length > 0 && name !== 'publish_scan' && name !== 'publish_decide' &&
    !name.startsWith('publish_redact') && PUBLISH_TOOL.test(name)
}

export function isPublishCommand(command) {
  if (typeof command !== 'string' || command.length === 0) return false
  return PUBLISH_COMMAND.test(command)
}

function shellCommandOf(args) {
  if (args === null || typeof args !== 'object') return ''
  for (const key of ['command', 'cmd', 'script', 'shellCommand']) {
    if (typeof args[key] === 'string' && args[key].length > 0) return args[key]
  }
  return ''
}

function quotedStrings(command) {
  const out = []
  const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g
  let match
  while ((match = re.exec(command)) !== null) {
    const value = (match[1] !== undefined ? match[1] : match[2]) || ''
    if (value.length >= 8) out.push(value)
  }
  return out
}

function tokensOf(command) {
  const tokens = []
  const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s]+)/g
  let match
  while ((match = re.exec(command)) !== null) {
    tokens.push((match[1] !== undefined ? match[1] : match[2] !== undefined ? match[2] : match[3]) || '')
  }
  return tokens.filter(Boolean)
}

function looksLikeFilePath(token) {
  if (typeof token !== 'string' || token.length === 0) return false
  if (/^(?:https?|ftp|s3|gs):/i.test(token)) return false
  if (token.indexOf('=') !== -1) return false
  const cleaned = token.replace(/^[@]/, '').replace(/[,;:]+$/, '')
  return TEXT_EXTENSIONS.has(extname(cleaned).toLowerCase())
}

function stripQuotes(value) {
  return String(value || '').replace(/^["']|["']$/g, '')
}

function sourcePathOf(command) {
  const tokens = tokensOf(command)
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (/^--source=/i.test(token)) return stripQuotes(token.slice('--source='.length))
    if (/^--source$/i.test(token) && index + 1 < tokens.length) return stripQuotes(tokens[index + 1])
    if (/^-C$/i.test(token) && index + 1 < tokens.length && tokens[index - 1] === 'git') return stripQuotes(tokens[index + 1])
  }
  return undefined
}

function explicitPathsOf(command) {
  const out = []
  const tokens = tokensOf(command)
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (/^--notes=/i.test(token) || /^--notes-file=/i.test(token) || /^--body-file=/i.test(token)) {
      out.push(stripQuotes(token.slice(token.indexOf('=') + 1)))
      continue
    }
    if (/^(?:--notes|--notes-file|--body-file|-T|--upload-file)$/i.test(token) && index + 1 < tokens.length) {
      const next = stripQuotes(tokens[index + 1])
      if (!next.startsWith('-')) out.push(next)
      continue
    }
    if (/^(?:-F|--form)$/i.test(token) && index + 1 < tokens.length) {
      const next = stripQuotes(tokens[index + 1])
      const at = next.indexOf('@')
      if (at >= 0) out.push(next.slice(at + 1))
      continue
    }
    if (/^(?:--source|--dir)$/i.test(token) && index + 1 < tokens.length) {
      out.push(stripQuotes(tokens[index + 1]))
      continue
    }
    if (looksLikeFilePath(token)) out.push(token.replace(/^[@]/, '').replace(/[,;:]+$/, ''))
  }
  return out
}

function collectArgStrings(args, label, out) {
  const queue = [{ value: args, path: '' }]
  let visited = 0
  while (queue.length > 0 && visited < MAX_INLINE_STRINGS) {
    const entry = queue.shift()
    visited += 1
    const value = entry.value
    if (typeof value === 'string') {
      if (value.length === 0) continue
      out.push({ label: label + (entry.path || '参数'), text: value })
      continue
    }
    if (Array.isArray(value)) {
      value.slice(0, 6).forEach(function (item, index) {
        queue.push({ value: item, path: entry.path + '[' + index + ']' })
      })
      continue
    }
    if (value !== null && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        const child = value[key]
        const childPath = entry.path === '' ? '.' + key : entry.path + '.' + key
        if (typeof child === 'string' || Array.isArray(child) || (child !== null && typeof child === 'object')) {
          queue.push({ value: child, path: childPath })
        }
      }
    }
  }
}

function collectArgPaths(args, out) {
  const queue = [{ value: args, path: '' }]
  let visited = 0
  while (queue.length > 0 && visited < 60) {
    const entry = queue.shift()
    visited += 1
    const value = entry.value
    if (typeof value === 'string') {
      const key = entry.path.split('.').pop() || ''
      if (PATH_KEYS.test(key) && value.length > 0 && value.length < 400) out.push(value)
      continue
    }
    if (Array.isArray(value)) {
      value.slice(0, 10).forEach(function (item, index) {
        queue.push({ value: item, path: entry.path + '[' + index + ']' })
      })
      continue
    }
    if (value !== null && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        const child = value[key]
        if (typeof child === 'string' || Array.isArray(child) || (child !== null && typeof child === 'object')) {
          queue.push({ value: child, path: entry.path === '' ? '.' + key : entry.path + '.' + key })
        }
      }
    }
  }
}

function readTextFile(path, cwd, settings) {
  const maxBytes = Number.isInteger(settings.maxFileBytes) && settings.maxFileBytes > 0
    ? settings.maxFileBytes
    : MAX_FILE_BYTES
  let absolute
  try {
    absolute = resolve(cwd || process.cwd(), path)
  } catch (error) {
    return { ok: false, error: 'invalid path' }
  }
  try {
    const info = statSync(absolute)
    if (!info.isFile()) return { ok: false, error: 'not a file', absolute: absolute }
    if (info.size > maxBytes) return { ok: false, error: 'too large', absolute: absolute }
    if (!TEXT_EXTENSIONS.has(extname(absolute).toLowerCase())) return { ok: false, error: 'not a text document', absolute: absolute }
    const text = readFileSync(absolute, 'utf8').replace(/\u0000/g, '')
    return { ok: true, text: text, absolute: absolute, bytes: info.size }
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error), absolute: absolute }
  }
}

function walkDocs(dir, depth, out, limit) {
  if (out.length >= limit || depth < 0) return
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    return
  }
  entries.sort(function (a, b) { return a.name < b.name ? -1 : 1 })
  for (const entry of entries) {
    if (out.length >= limit) return
    if (entry.name.startsWith('.')) continue
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      walkDocs(join(dir, entry.name), depth - 1, out, limit)
      continue
    }
    if (!entry.isFile()) continue
    if (!TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue
    out.push(join(dir, entry.name))
  }
}

function repoDocumentPaths(dir) {
  const out = []
  const seen = new Set()
  function add(path) {
    const key = pathKey(path)
    if (seen.has(key)) return
    seen.add(key)
    out.push(path)
  }
  for (const name of ['README.md', 'readme.md', 'Readme.md', 'README.mdx', 'index.html', 'landing.html']) {
    const path = join(dir, name)
    if (existsSync(path)) add(path)
  }
  try {
    const root = readdirSync(dir, { withFileTypes: true })
    for (const entry of root) {
      if (out.length >= MAX_FILES) break
      if (!entry.isFile()) continue
      if (!/^readme(?:[^/]*)?\.(?:md|markdown)$/i.test(entry.name)) continue
      add(join(dir, entry.name))
    }
  } catch (error) {
    // A missing directory is not an error for a gate: it simply has nothing to read.
  }
  const docs = join(dir, 'docs')
  if (existsSync(docs)) {
    const found = []
    walkDocs(docs, 2, found, MAX_FILES)
    for (const path of found) {
      if (out.length >= MAX_FILES) break
      add(path)
    }
  }
  return out
}

/**
 * Determine publish intent and collect every piece of text this call exposes.
 *
 * Returns applicable=false for ordinary tool calls so the host can pass them
 * through without file I/O.
 */
export function collectContent(input) {
  const settings = input && typeof input.settings === 'object' && input.settings !== null ? input.settings : {}
  const name = typeof input.name === 'string' ? input.name : ''
  const args = input.args
  const cwd = typeof input.cwd === 'string' && input.cwd.length > 0 ? input.cwd : process.cwd()
  const command = shellCommandOf(args)
  const toolIntent = isPublishTool(name)
  const commandIntent = isPublishCommand(command)
  const applicable = toolIntent || commandIntent

  if (!applicable) {
    return { applicable: false, intent: '', sources: [], files: 0, paths: [], repoDir: undefined, truncated: false }
  }

  const sources = []
  const seenText = new Set()
  const paths = []
  let truncated = false

  function addInline(label, text) {
    if (typeof text !== 'string' || text.length === 0) return
    if (text.length > MAX_INLINE_CHARS) truncated = true
    const clipped = text.length > MAX_INLINE_CHARS ? text.slice(0, MAX_INLINE_CHARS) : text
    const key = label + '\u0000' + clipped
    if (seenText.has(key)) return
    seenText.add(key)
    sources.push({ label: label, text: clipped, kind: 'inline' })
  }

  if (command.length > 0) {
    addInline('命令', command)
    for (const value of quotedStrings(command)) addInline('命令引号内容', value)
    for (const path of explicitPathsOf(command)) paths.push(path)
    const sourceDir = sourcePathOf(command)
    if (sourceDir !== undefined) paths.push(sourceDir)
  }

  if (args !== null && typeof args === 'object') {
    const strings = []
    collectArgStrings(args, '参数', strings)
    for (const entry of strings) {
      if (command.length > 0 && /\.(command|cmd|script|shellCommand)$/i.test(entry.label)) continue
      const key = entry.label.split('.').pop() || ''
      if (CONTENT_KEYS.test(key) || strings.length <= 8) addInline(entry.label, entry.text)
    }
    collectArgPaths(args, paths)
  }

  const files = []
  const seenFiles = new Set()
  const maxFiles = Number.isInteger(settings.maxFiles) && settings.maxFiles > 0 ? settings.maxFiles : MAX_FILES
  let repoDir
  const sourceDir = command.length > 0 ? sourcePathOf(command) : undefined
  if (sourceDir !== undefined) {
    try {
      const absolute = resolve(cwd, sourceDir)
      if (existsSync(absolute) && statSync(absolute).isDirectory()) repoDir = absolute
    } catch (error) {
      repoDir = undefined
    }
  }
  const repoIntent = /(?:git\s+(?:-C\s+\S+\s+)?push|gh\s+repo\s+create|(?:npm|pnpm|yarn)\s+publish|gh\s+release\s+create)/i.test(command)
  if (repoIntent && repoDir === undefined) repoDir = cwd

  if (repoDir !== undefined) {
    for (const path of repoDocumentPaths(repoDir)) {
      if (files.length >= maxFiles) {
        truncated = true
        break
      }
      const absolute = resolve(path)
      const key = pathKey(absolute)
      if (seenFiles.has(key)) continue
      seenFiles.add(key)
      files.push(absolute)
    }
  }

  for (const path of paths) {
    if (files.length >= maxFiles) {
      truncated = true
      break
    }
    let absolute
    try {
      absolute = resolve(cwd, path)
    } catch (error) {
      continue
    }
    if (seenFiles.has(pathKey(absolute))) continue
    try {
      const info = statSync(absolute)
      if (info.isDirectory()) {
        const docs = []
        walkDocs(absolute, 2, docs, maxFiles)
        for (const doc of docs) {
          if (files.length >= maxFiles) {
            truncated = true
            break
          }
          const docAbsolute = resolve(doc)
          const docKey = pathKey(docAbsolute)
          if (seenFiles.has(docKey)) continue
          seenFiles.add(docKey)
          files.push(docAbsolute)
        }
        continue
      }
    } catch (error) {
      // A path that does not exist is reported as a missing source below only
      // when it looks like a document; never throw out of a gate.
    }
    if (!TEXT_EXTENSIONS.has(extname(absolute).toLowerCase())) continue
    seenFiles.add(pathKey(absolute))
    files.push(absolute)
  }

  let total = sources.reduce(function (sum, source) { return sum + source.text.length }, 0)
  const loaded = []
  for (const absolute of files) {
    if (loaded.length >= maxFiles || total >= MAX_TOTAL_CHARS) {
      truncated = true
      break
    }
    const result = readTextFile(absolute, cwd, settings)
    if (!result.ok) {
      if (result.error === 'too large') truncated = true
      continue
    }
    const clipped = result.text.length > MAX_INLINE_CHARS ? result.text.slice(0, MAX_INLINE_CHARS) : result.text
    if (result.text.length > MAX_INLINE_CHARS) truncated = true
    const label = '文件 ' + relativeLabel(result.absolute)
    if (seenText.has(label + '\u0000' + clipped)) continue
    seenText.add(label + '\u0000' + clipped)
    loaded.push({ label: label, text: clipped, kind: 'file', path: result.absolute })
    total += clipped.length
  }
  for (const entry of loaded) sources.push(entry)

  return {
    applicable: true,
    intent: toolIntent ? 'tool' : 'command',
    sources: sources,
    files: loaded.length,
    paths: files,
    repoDir: repoDir,
    truncated: truncated,
    command: command,
  }
}

/**
 * Read documents named explicitly by the panel or by publish_scan. Same safety
 * limits as the automatic collector: text extensions only, bounded files and
 * bytes, no directory walking outside the chosen source tree.
 */
export function readSourcesFromPaths(paths, cwd, settings) {
  const options = settings && typeof settings === 'object' ? settings : {}
  const maxFiles = Number.isInteger(options.maxFiles) && options.maxFiles > 0 ? options.maxFiles : MAX_FILES
  const base = typeof cwd === 'string' && cwd.length > 0 ? cwd : process.cwd()
  const sources = []
  const files = []
  const seen = new Set()
  let truncated = false
  let total = 0

  function addFile(absolute) {
    if (files.length >= maxFiles || total >= MAX_TOTAL_CHARS) {
      truncated = true
      return
    }
    if (seen.has(pathKey(absolute))) return
    seen.add(pathKey(absolute))
    const result = readTextFile(absolute, base, options)
    if (!result.ok) {
      if (result.error === 'too large') truncated = true
      return
    }
    const clipped = result.text.length > MAX_INLINE_CHARS ? result.text.slice(0, MAX_INLINE_CHARS) : result.text
    if (result.text.length > MAX_INLINE_CHARS) truncated = true
    files.push(result.absolute)
    sources.push({ label: '文件 ' + relativeLabel(result.absolute), text: clipped, kind: 'file', path: result.absolute })
    total += clipped.length
  }

  const list = Array.isArray(paths) ? paths : []
  for (const entry of list.slice(0, maxFiles * 2)) {
    if (typeof entry !== 'string' || entry.length === 0) continue
    let absolute
    try {
      absolute = resolve(base, entry)
    } catch (error) {
      continue
    }
    let info
    try {
      info = statSync(absolute)
    } catch (error) {
      continue
    }
    if (info.isDirectory()) {
      const found = []
      walkDocs(absolute, 2, found, maxFiles)
      for (const doc of found) addFile(resolve(doc))
      continue
    }
    if (!info.isFile()) continue
    if (!TEXT_EXTENSIONS.has(extname(absolute).toLowerCase())) continue
    addFile(absolute)
  }

  return { sources: sources, files: files.length, truncated: truncated, chars: total }
}

export function relativeLabel(absolute) {
  const text = String(absolute || '')
  const normalized = text.replace(/\\/g, '/')
  const slash = normalized.lastIndexOf('/')
  return slash >= 0 ? normalized.slice(Math.max(0, normalized.lastIndexOf('/', slash - 1) + 1)) : normalized
}

export const LIMITS = {
  MAX_FILE_BYTES: MAX_FILE_BYTES,
  MAX_FILES: MAX_FILES,
  MAX_INLINE_STRINGS: MAX_INLINE_STRINGS,
  MAX_INLINE_CHARS: MAX_INLINE_CHARS,
  MAX_TOTAL_CHARS: MAX_TOTAL_CHARS,
}