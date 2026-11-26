#!/usr/bin/env node
/**
 * Build browser clients from ordered, plain-concatenated source segments.
 *
 * Usage:
 *   node scripts/build-client.mjs --pkg <name> [--check]
 *   node scripts/build-client.mjs --all [--check]
 *   node scripts/build-client.mjs [--check]
 *
 * No package selection builds every package with a src/client directory.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SourceMap } from 'node:module'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGES_DIR = path.join(REPO_ROOT, 'packages')
const SEGMENT_DECL = /^\/\/ @segment: ([A-Za-z0-9][A-Za-z0-9._-]*)\r?$/
const PACKAGE_NAME = /^[a-z0-9][a-z0-9-]*$/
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
      if (!PACKAGE_NAME.test(pkg)) throw new Error('invalid package name: ' + pkg)
    } else if (arg === '--all') {
      all = true
    } else if (arg === '--check') {
      check = true
    } else {
      throw new Error('unknown argument: ' + arg)
    }
  }
  if (pkg !== null && all) throw new Error('--pkg and --all are mutually exclusive')
  return { pkg, check }
}

function readDirectory(dir, kind) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    throw new Error('cannot read ' + kind + ': ' + dir + ' (' + error.message + ')')
  }
}

function listPackages() {
  return readDirectory(PACKAGES_DIR, 'packages directory')
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .filter(name => {
      try {
        return fs.statSync(path.join(PACKAGES_DIR, name, 'src', 'client')).isDirectory()
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false
        throw error
      }
    })
    .sort()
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

function readSegment(srcDir, file) {
  const fullPath = path.join(srcDir, file)
  const full = fs.readFileSync(fullPath, 'utf8')
  const newline = full.indexOf('\n')
  const first = newline < 0 ? full : full.slice(0, newline)
  const match = SEGMENT_DECL.exec(first)
  if (!match) throw new Error(file + ': line 1 must be exactly "// @segment: <name>"')
  return { file, name: match[1], full, body: newline < 0 ? '' : full.slice(newline + 1) }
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

function makeMap(segments, file) {
  const mappings = []
  let previousSource = 0
  let previousLine = 0
  for (let sourceIndex = 0; sourceIndex < segments.length; sourceIndex++) {
    const body = segments[sourceIndex].body
    // A trailing newline terminates a line; it does not add another empty line.
    // An empty body still owns a mapping so its output boundary remains explicit.
    const lineCount = body.length === 0 ? 1 : body.split('\n').length - (body.endsWith('\n') ? 1 : 0)
    for (let line = 0; line < lineCount; line++) {
      const sourceLine = line + 1 // Body line 1 is source line 2; both are zero-based here.
      mappings.push(vlq(0) + vlq(sourceIndex - previousSource) + vlq(sourceLine - previousLine) + vlq(0))
      previousSource = sourceIndex
      previousLine = sourceLine
    }
  }
  return {
    version: 3,
    file,
    sourceRoot: '../../src/client/',
    sources: segments.map(segment => segment.file),
    sourcesContent: segments.map(segment => segment.full),
    names: [],
    mappings: mappings.join(';'),
  }
}

function verifyMappings(map, output) {
  // Check generated line origins and total line coverage with Node's VLQ decoder.
  const sourceMap = new SourceMap(map)
  const expected = []
  for (let index = 0; index < map.sources.length; index++) {
    const content = map.sourcesContent[index]
    const newline = content.indexOf('\n')
    const body = newline < 0 ? '' : content.slice(newline + 1)
    const count = body.length === 0 ? 1 : body.split('\n').length - (body.endsWith('\n') ? 1 : 0)
    for (let line = 0; line < count; line++) expected.push([map.sources[index], line + 1])
  }
  const generatedLines = expected.length
  for (let line = 0; line < expected.length; line++) {
    const origin = sourceMap.findEntry(line, 0)
    if (!origin || origin.originalSource !== expected[line][0] ||
        origin.originalLine !== expected[line][1] || origin.originalColumn !== 0) {
      throw new Error('source map mismatch at generated line ' + (line + 1))
    }
  }
}

function buildPackage(name) {
  const pkgRoot = path.join(PACKAGES_DIR, name)
  const srcDir = path.join(pkgRoot, 'src', 'client')
  try {
    if (!fs.statSync(srcDir).isDirectory()) throw new Error('not a directory')
  } catch (error) {
    throw new Error('package source directory is unavailable: ' + srcDir + ' (' + error.message + ')')
  }
  const files = listSegments(srcDir)
  const segments = files.map(file => readSegment(srcDir, file))
  const names = new Set()
  for (const segment of segments) {
    if (names.has(segment.name)) throw new Error('duplicate segment name: ' + segment.name)
    names.add(segment.name)
  }
  const output = segments.map(segment => segment.body).join('')
  try {
    new Function(output)
  } catch (error) {
    throw new Error('generated JavaScript has invalid syntax: ' + error.message)
  }
  const map = makeMap(segments, 'client.js')
  verifyMappings(map, output)
  const outFile = path.join(pkgRoot, 'plugin', 'lib', 'client.js')
  const mapFile = outFile + '.map'
  const mapText = JSON.stringify(map)
  const stats = 'segments=' + files.length +
    ' lines=' + (output.length === 0 ? 0 : output.split('\n').length - (output.endsWith('\n') ? 1 : 0)) +
    ' bytes=' + Buffer.byteLength(output) + ' map=' + Buffer.byteLength(mapText)
  return { name, output, mapText, outFile, mapFile, stats }
}

function readProduct(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

function processPackage(name, check) {
  const result = buildPackage(name)
  const current = readProduct(result.outFile)
  const currentMap = readProduct(result.mapFile)
  if (check) {
    if (current === null) throw new Error('product missing: ' + result.outFile)
    if (current !== result.output) throw new Error('product out of sync: ' + result.outFile)
    if (currentMap === null) throw new Error('map missing: ' + result.mapFile)
    if (currentMap !== result.mapText) throw new Error('map out of sync: ' + result.mapFile)
    console.log('BUILD_CHECK_OK pkg=' + name + ' ' + result.stats)
    return
  }
  if (current === result.output && currentMap === result.mapText) {
    console.log('BUILD_UNCHANGED pkg=' + name + ' ' + result.stats)
    return
  }
  fs.mkdirSync(path.dirname(result.outFile), { recursive: true })
  if (current !== result.output) fs.writeFileSync(result.outFile, result.output)
  if (currentMap !== result.mapText) fs.writeFileSync(result.mapFile, result.mapText)
  console.log('BUILD_OK pkg=' + name + ' ' + result.stats)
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
  let packages
  try {
    packages = options.pkg ? [options.pkg] : listPackages()
    if (!packages.length) throw new Error('no packages with src/client found')
  } catch (error) {
    console.error('BUILD_FAIL ' + error.message)
    process.exitCode = 1
    return
  }
  let failed = false
  for (const name of packages) {
    try {
      processPackage(name, options.check)
    } catch (error) {
      failed = true
      console.error('BUILD_FAIL pkg=' + name + ' ' + error.message)
    }
  }
  if (failed) process.exitCode = 1
}

main()
