#!/usr/bin/env node
/**
 * Build the single dsbot-addons browser bundle from ordered source segments.
 *
 * Usage:
 *   node scripts/build-client.mjs [--all] [--check]
 *   node scripts/build-client.mjs --pkg dsbot-addons [--check]
 *
 * Layout: src/client/shell/ plus one directory per component. Shell segments
 * and every component are concatenated in filename order. Each component is
 * wrapped in its own function closure inside the factory, so module-level
 * bindings (FIBRE, STYLE_MARK, liveFibres, apply, snapshot, injectStyles)
 * never collide across components. The generated module table is emitted
 * above the shell body, which mounts each component as a child Cordis fibre.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SourceMap } from 'node:module'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC_ROOT = path.join(REPO_ROOT, 'src', 'client')
const SHELL_DIR = 'shell'
const COMPONENTS = [
  { dir: 'sidebar-enhance', key: 'sidebarEnhance' },
  { dir: 'group-tree', key: 'groupTree' },
  { dir: 'todolist', key: 'todolist' },
]
const PACKAGE_NAME = 'dsbot-addons'
const PRODUCT_FILE = path.join(REPO_ROOT, 'lib', 'client.js')
const SEGMENT_DECL = /^\/\/ @segment: ([A-Za-z0-9][A-Za-z0-9._-]*)\r?$/
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function parseArgs(argv) {
  let pkg = null
  let all = false
  let check = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--pkg') {
      if (pkg !== null || i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
        throw new Error('--pkg requires exactly one package name')
      }
      pkg = argv[++i]
    } else if (arg === '--all') {
      all = true
    } else if (arg === '--check') {
      check = true
    } else {
      throw new Error('unknown argument: ' + arg)
    }
  }
  if (pkg !== null && all) throw new Error('--pkg and --all are mutually exclusive')
  if (pkg !== null && pkg !== PACKAGE_NAME) throw new Error('unknown package: ' + pkg)
  return { check }
}

function readDirectory(dir, kind) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    throw new Error('cannot read ' + kind + ': ' + dir + ' (' + error.message + ')')
  }
}

function listSegments(srcDir) {
  const entries = readDirectory(srcDir, 'source directory')
  const files = entries.filter(entry => entry.isFile() && entry.name.endsWith('.js')).map(entry => entry.name)
  if (!files.length) throw new Error('no .js segment files in ' + srcDir)
  const invalid = entries.find(entry =>
    !entry.name.endsWith('.js') || !(entry.isFile() || entry.isSymbolicLink()))
  if (invalid) throw new Error('unsupported entry in source directory: ' + invalid.name)
  return files.sort()
}

function readSegment(dir, label, file) {
  const fullPath = path.join(dir, file)
  const full = fs.readFileSync(fullPath, 'utf8')
  const newline = full.indexOf('\n')
  const first = newline < 0 ? full : full.slice(0, newline)
  const match = SEGMENT_DECL.exec(first)
  if (!match) throw new Error(label + '/' + file + ': line 1 must be exactly "// @segment: <name>"')
  return { label: label + '/' + file, name: match[1], full, body: newline < 0 ? '' : full.slice(newline + 1) }
}

function readSegments(dir, label) {
  const files = listSegments(dir)
  const segments = files.map(file => readSegment(dir, label, file))
  const names = new Set()
  for (const segment of segments) {
    if (names.has(segment.name)) throw new Error('duplicate segment name in ' + label + ': ' + segment.name)
    names.add(segment.name)
  }
  return segments
}

function vlq(value) {
  if (!Number.isSafeInteger(value)) throw new Error('source map offset is not a safe integer')
  let unsigned = value < 0 ? ((-value) << 1) | 1 : value << 1
  let encoded = ''
  do {
    let digit = unsigned & 31
    unsigned >>>= 5
    if (unsigned) digit |= 32
    encoded += BASE64[digit]
  } while (unsigned)
  return encoded
}

function makeMap(entries, generatedLines, file) {
  const lines = new Array(generatedLines).fill('')
  let previousSource = 0
  let previousLine = 0
  for (let sourceIndex = 0; sourceIndex < entries.length; sourceIndex++) {
    const { body, startLine } = entries[sourceIndex]
    // A trailing newline terminates a line; it does not add another empty line.
    // An empty body still owns a mapping so its output boundary remains explicit.
    const lineCount = body.length === 0 ? 1 : body.split('\n').length - (body.endsWith('\n') ? 1 : 0)
    for (let line = 0; line < lineCount; line++) {
      const sourceLine = line + 1 // Body line 1 is source line 2; both are zero-based here.
      lines[startLine + line] = vlq(0) + vlq(sourceIndex - previousSource) +
        vlq(sourceLine - previousLine) + vlq(0)
      previousSource = sourceIndex
      previousLine = sourceLine
    }
  }
  return {
    version: 3,
    file,
    sourceRoot: '../src/client/',
    sources: entries.map(entry => entry.source),
    sourcesContent: entries.map(entry => entry.full),
    names: [],
    mappings: lines.join(';'),
  }
}

function verifyMappings(map) {
  // Check every segment line lands on its generated line with Node's decoder.
  const sourceMap = new SourceMap(map)
  const expected = []
  for (let index = 0; index < map.sources.length; index++) {
    const content = map.sourcesContent[index]
    const newline = content.indexOf('\n')
    const body = newline < 0 ? '' : content.slice(newline + 1)
    const count = body.length === 0 ? 1 : body.split('\n').length - (body.endsWith('\n') ? 1 : 0)
    for (let line = 0; line < count; line++) expected.push([map.sources[index], line + 1])
  }
  let cursor = 0
  const generated = map.mappings.split(';')
  for (let line = 0; line < generated.length; line++) {
    if (!generated[line]) continue
    const origin = sourceMap.findEntry(line, 0)
    if (!origin || origin.originalSource !== expected[cursor][0] ||
        origin.originalLine !== expected[cursor][1] || origin.originalColumn !== 0) {
      throw new Error('source map mismatch at generated line ' + (line + 1))
    }
    cursor += 1
  }
  if (cursor !== expected.length) throw new Error('source map is missing segment lines')
}

function buildBundle() {
  const shellSegments = readSegments(path.join(SRC_ROOT, SHELL_DIR), SHELL_DIR)
  const components = COMPONENTS.map(component => ({
    ...component,
    segments: readSegments(path.join(SRC_ROOT, component.dir), component.dir),
  }))
  const entries = []
  let output = ''
  let generatedLine = 0

  function write(text) {
    output += text
    for (let i = 0; i < text.length; i++) if (text[i] === '\n') generatedLine += 1
  }

  function writeSegment(segment) {
    entries.push({ source: segment.label, full: segment.full, body: segment.body, startLine: generatedLine })
    write(segment.body)
  }

  write('\t// Generated by scripts/build-client.mjs; edit src/client segments instead.\n')
  write('window.__ModuleLoader__.load({\n\tid: "dsbot-addons",\n\tfactory: (require) => {\n')
  write('\t\tvar module = { exports: {} };\n\t\tvar exports = module.exports;\n')
  write('\t\tObject.defineProperty(exports, Symbol.toStringTag, { value: "Module" });\n\n')
  write('\t\tvar __DSBOT_ADDONS_COMPONENTS__ = {\n')
  components.forEach((component, index) => {
    write('\t\t\t' + JSON.stringify(component.key) + ': (function (require) {\n')
    write('\t\t\t\tvar module = { exports: {} };\n\t\t\t\tvar exports = module.exports;\n')
    write('\t\t\t\tObject.defineProperty(exports, Symbol.toStringTag, { value: "Module" });\n')
    for (const segment of component.segments) writeSegment(segment)
    write('\n\t\t\t\treturn module.exports;\n\t\t\t})(require)')
    write(index + 1 < components.length ? ',\n' : '\n')
  })
  write('\t\t};\n\n')
  for (const segment of shellSegments) writeSegment(segment)
  write('\n\t\treturn module.exports;\n\t}\n});\n')

  try {
    new Function(output)
  } catch (error) {
    throw new Error('generated JavaScript has invalid syntax: ' + error.message)
  }
  const map = makeMap(entries, generatedLine + 1, 'client.js')
  verifyMappings(map)
  const mapText = JSON.stringify(map)
  const stats = 'components=' + components.length +
    ' segments=' + entries.length +
    ' lines=' + (output.length === 0 ? 0 : output.split('\n').length - (output.endsWith('\n') ? 1 : 0)) +
    ' bytes=' + Buffer.byteLength(output) + ' map=' + Buffer.byteLength(mapText)
  return { output, mapText, stats }
}

function readProduct(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error('BUILD_FAIL ' + error.message)
    process.exitCode = 1
    return
  }
  let result
  try {
    result = buildBundle()
  } catch (error) {
    console.error('BUILD_FAIL pkg=' + PACKAGE_NAME + ' ' + error.message)
    process.exitCode = 1
    return
  }
  const current = readProduct(PRODUCT_FILE)
  const currentMap = readProduct(PRODUCT_FILE + '.map')
  if (options.check) {
    try {
      if (current === null) throw new Error('product missing: ' + PRODUCT_FILE)
      if (current !== result.output) throw new Error('product out of sync: ' + PRODUCT_FILE)
      if (currentMap === null) throw new Error('map missing: ' + PRODUCT_FILE + '.map')
      if (currentMap !== result.mapText) throw new Error('map out of sync: ' + PRODUCT_FILE + '.map')
    } catch (error) {
      console.error('BUILD_FAIL pkg=' + PACKAGE_NAME + ' ' + error.message)
      process.exitCode = 1
      return
    }
    console.log('BUILD_CHECK_OK pkg=' + PACKAGE_NAME + ' ' + result.stats)
    return
  }
  if (current === result.output && currentMap === result.mapText) {
    console.log('BUILD_UNCHANGED pkg=' + PACKAGE_NAME + ' ' + result.stats)
    return
  }
  fs.mkdirSync(path.dirname(PRODUCT_FILE), { recursive: true })
  if (current !== result.output) fs.writeFileSync(PRODUCT_FILE, result.output)
  if (currentMap !== result.mapText) fs.writeFileSync(PRODUCT_FILE + '.map', result.mapText)
  console.log('BUILD_OK pkg=' + PACKAGE_NAME + ' ' + result.stats)
}

main()
