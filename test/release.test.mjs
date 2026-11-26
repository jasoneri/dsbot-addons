import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const hook = join(root, '.githooks/commit-msg')

async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-release-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

async function commitMessage(t, subject) {
  const directory = await temporaryDirectory(t)
  const path = join(directory, 'message.txt')
  await writeFile(path, `${subject}\n\nBody text\n`, 'utf8')
  return spawnSync(hook, [path], {
    encoding: 'utf8',
    env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
  })
}

test('release: root manifest exposes the zero-install public toolchain', () => {
  assert.equal(manifest.name, 'dsbot-addons')
  assert.equal(manifest.version, '0.1.0')
  assert.equal(manifest.private, true)
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.license, 'Apache-2.0')
  assert.deepEqual(manifest.engines, { node: '>=22' })
  assert.deepEqual(manifest.scripts, {
    build: 'node scripts/build-client.mjs --all',
    check: 'node scripts/build-client.mjs --all --check',
    test: 'node --test test/*.test.mjs',
  })
  assert.equal(manifest.dependencies, undefined)
  assert.equal(manifest.devDependencies, undefined)
})

test('release: commit hook is executable and accepts conventional and generated subjects', async t => {
  assert.ok((await stat(hook)).mode & 0o111)
  const accepted = [
    'feat(dsbot-group-tree): 支持细线血缘树',
    'fix: 修复并发写入冲突',
    'docs(dsbot-todolist): 同步 50 码点说明',
    'test(scripts): 覆盖 72 码点边界',
    'style(dsbot-sidebar-enhance): 整理状态样式',
    'ci: 更新公开检查',
    'feat: ' + '界'.repeat(66),
    'feat: 支持emoji😀',
    'Merge feature/example',
    'Revert "feat: previous subject"',
    'fixup! feat: previous subject',
    'squash! fix: previous subject',
  ]
  for (const subject of accepted) {
    const result = await commitMessage(t, subject)
    assert.equal(result.status, 0, `${subject}: ${result.stderr}`)
  }
})

test('release: commit hook rejects bad forms and subjects above 72 code points', async t => {
  const rejected = [
    'feat(dsbot-group-tree):',
    'feat(DSBOT): 大写 scope',
    'feat(dsbot_group_tree): 下划线 scope',
    'unknown: 未知类型',
    'feat(dsbot-group-tree) missing colon',
    'feat(dsbot-group-tree): ',
    'feat: ' + '界'.repeat(67),
    'feat: ' + '😀'.repeat(67),
    'feat(dsbot-group-tree): missing Chinese subject',
  ]
  for (const subject of rejected) {
    const result = await commitMessage(t, subject)
    assert.equal(result.status, 1, subject)
    assert.match(result.stderr, /commit-msg:/)
  }
  const missing = spawnSync(hook, [], { encoding: 'utf8' })
  assert.equal(missing.status, 2)
  assert.match(missing.stderr, /expected the path/)
})

test('release: hook and ignore rules keep assets public and private paths out', async () => {
  const [hookSource, ignore] = await Promise.all([
    readFile(hook, 'utf8'),
    readFile(join(root, '.gitignore'), 'utf8'),
  ])
  assert.doesNotMatch(hookSource, /\/Users\/|@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|npm install|git config/)
  assert.match(ignore, /^\/\.trellis\/$/m)
  assert.match(ignore, /^!docs\/images\/\*\*$/m)
  assert.doesNotMatch(ignore, /^docs\/\*\*\/\*\.(gif|png)$/m)
})

const expectedAssets = {
  'sidebar-enhance': [
    'se-group-pill-spring.gif', 'se-badge-trio.gif', 'se-pill-ecg-wave.gif',
    'se-func-float.gif', 'se-color-rules.png', 'se-group-pill-palette12.gif',
    'se-group-pill-hide-unpinned.gif',
  ],
  'group-tree': ['group-tree-fork-popup.png', 'group-tree-lineage.gif', 'group-tree-merge.gif'],
  todolist: ['todolist-flyout.gif', 'todolist-composer-undo.gif'],
}

function hasRasterMagic(bytes) {
  const isPng = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const isGif = bytes.length >= 6 && (bytes.subarray(0, 6).toString('ascii') === 'GIF87a' || bytes.subarray(0, 6).toString('ascii') === 'GIF89a')
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  return isPng || isGif || isJpeg
}

test('release: exactly twelve real demo assets are tracked within the size limit', async () => {
  for (const [directory, names] of Object.entries(expectedAssets)) {
    assert.deepEqual((await readdir(join(root, 'docs/images', directory))).sort(), names.sort())
    for (const name of names) {
      const published = await readFile(join(root, 'docs/images', directory, name))
      assert.ok(published.length > 0, `${name} is empty`)
      assert.ok(published.length <= 2.4 * 1024 * 1024, `${name} is too large`)
      assert.notEqual(published.subarray(0, 15).toString('ascii'), '<svg')
      assert.ok(hasRasterMagic(published), `${name} is not a valid raster image (PNG/GIF/JPEG)`)
    }
  }
})

const documents = [
  'README.md', 'README.zh-CN.md', 'CONTRIBUTING.md', 'CONTRIBUTING.zh-CN.md',
  'packages/dsbot-sidebar-enhance/README.md', 'packages/dsbot-sidebar-enhance/README.zh-CN.md',
  'packages/dsbot-group-tree/README.md', 'packages/dsbot-group-tree/README.zh-CN.md',
  'packages/dsbot-todolist/README.md', 'packages/dsbot-todolist/README.zh-CN.md',
]

test('release: bilingual documents have symmetric headings and valid local Markdown/image links', async () => {
  for (const document of documents) {
    const source = await readFile(join(root, document), 'utf8')
    const lineCount = source.trimEnd().split('\n').length
    assert.doesNotMatch(source, /127\.0\.0\.1|\/Users\/|~\/svc\/|i\.imgur|user-images\.githubusercontent/)
    const images = [...source.matchAll(/<img\s+([^>]+)>/g)].map(match => match[1])
    assert.ok(images.length > 0 || document.includes('CONTRIBUTING'))
    for (const attributes of images) {
      if (attributes.includes('shields.io')) {
        assert.match(attributes, /style=flat-square/)
        continue
      }
      assert.match(attributes, /\balt="[^"]+"/)
      assert.match(attributes, /\bwidth="\d+"/)
      const src = attributes.match(/\bsrc="([^"]+)"/)?.[1]
      assert.ok(src && !isAbsolute(src), `${document}: ${src}`)
      assert.ok((await stat(resolve(root, dirname(document), src))).isFile())
    }
    const localLinks = [...source.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)]
      .map(match => match[1])
      .filter(link => !/^(?:[a-z]+:|#)/i.test(link))
    const imageLinks = [...source.matchAll(/<a href="([^"]+)"><img src="([^"]+)"/g)]
    assert.ok(imageLinks.length > 0 || document.includes('CONTRIBUTING'))
    for (const match of imageLinks) {
      assert.match(match[2], /style=flat-square/)
      localLinks.push(match[1])
    }
    for (const link of localLinks) {
      const target = resolve(root, dirname(document), link.split('#')[0])
      assert.ok((await stat(target)).isFile() || (await stat(target)).isDirectory(), `${document}: ${link}`)
    }
    if (document.includes('README')) {
      const nonBadgeImages = images.filter(attributes => !attributes.includes('shields.io'))
      assert.doesNotMatch(nonBadgeImages[0], /loading="lazy"/)
      for (const attributes of nonBadgeImages.slice(1)) assert.match(attributes, /loading="lazy"/)
    }
  }
  const pairs = [
    ['README.md', 'README.zh-CN.md'],
    ['CONTRIBUTING.md', 'CONTRIBUTING.zh-CN.md'],
    ...['dsbot-sidebar-enhance', 'dsbot-group-tree', 'dsbot-todolist'].map(name => [
      `packages/${name}/README.md`, `packages/${name}/README.zh-CN.md`,
    ]),
  ]
  for (const [english, chinese] of pairs) {
    const en = await readFile(join(root, english), 'utf8')
    const zh = await readFile(join(root, chinese), 'utf8')
    const levels = source => [...source.matchAll(/^##+ /gm)].map(match => match[0])
    assert.deepEqual(levels(en), levels(zh), `${english} / ${chinese}`)
    assert.equal(en.trimEnd().split('\n').length, zh.trimEnd().split('\n').length, `${english} / ${chinese} line count`)
    const commands = source => [...source.matchAll(/^\s*(dsh plugin --profile web add [^\n`]+)/gm)]
      .map(match => match[1])
    assert.deepEqual(commands(en), commands(zh))
  }
})
