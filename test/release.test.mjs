import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const hook = join(root, '.githooks/commit-msg')
const prePushHook = join(root, '.githooks/pre-push')

async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-release-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

async function commitMessage(t, content) {
  const directory = await temporaryDirectory(t)
  const path = join(directory, 'message.txt')
  const full = content.includes('\n') ? `${content}\n` : `${content}\n\nBody text\n`
  await writeFile(path, full, 'utf8')
  return spawnSync(hook, [path], {
    encoding: 'utf8',
    env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
  })
}

test('release: root manifest exposes the zero-install public toolchain', () => {
  assert.equal(manifest.name, 'dsbot-addons')
  assert.equal(manifest.version, '0.1.0')
  assert.equal(manifest.private, undefined)
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.license, 'Apache-2.0')
  assert.equal(manifest.main, 'lib/index.js')
  assert.deepEqual(manifest.exports, {
    '.': './lib/index.js',
    './client': './lib/client.js',
    './package.json': './package.json',
    './cordis.patch.yml': './cordis.patch.yml',
  })
  assert.deepEqual(manifest.files, ['lib/', 'cordis.patch.yml'])
  assert.deepEqual(manifest.dsh, {
    bundle: { patch: './cordis.patch.yml' },
    client: {
      platform: 'web',
      inject: [
        '@deepseek-ai/dsh-client-connection',
        '@deepseek-ai/dsh-client-ui-renderer',
        '@deepseek-ai/dsh-client-ui-sidebar',
      ],
    },
  })
  assert.deepEqual(manifest.engines, { node: '>=22' })
  assert.deepEqual(manifest.scripts, {
    build: 'node scripts/build-client.mjs --all',
    check: 'node scripts/build-client.mjs --all --check',
    test: 'node --test test/*.test.mjs',
  })
  assert.equal(manifest.dependencies, undefined)
  assert.equal(manifest.devDependencies, undefined)
})

test('release: commit hook is executable and accepts English conventional and generated messages', async t => {
  assert.ok((await stat(hook)).mode & 0o111)
  const accepted = [
    'feat(dsbot-group-tree): support fine-line lineage tree',
    'fix: resolve concurrent write conflict',
    'docs(dsbot-todolist): clarify 50-code-point limit',
    'test(scripts): cover 72-char English commit boundary',
    'style(dsbot-sidebar-enhance): tighten badge alignment',
    'ci: add workflow check for English commit messages',
    'feat: ' + 'a'.repeat(66),
    'feat(dsbot-sidebar-enhance): add vertical drag handle\n\nClamp top inside 10–90% viewport band.',
    '# comment line ignored\nfeat: skip leading comment lines',
    'feat: allow git scissors below body\n\nEnglish details.\n\n# ------------------------ >8 ------------------------\n# 中文注释在 scissors 之后忽略',
    'Merge feature/example',
    'Revert "feat: previous subject"',
    'Revert "feat(dsbot-sidebar-enhance): 设置持久化升插件服务端"',
    'fixup! feat: previous subject',
    'squash! fix: previous subject',
    'amend! docs: previous subject',
  ]
  for (const subject of accepted) {
    const result = await commitMessage(t, subject)
    assert.equal(result.status, 0, `${subject}: ${result.stderr}`)
  }
})

test('release: commit hook rejects Chinese, bad forms, and subjects above 72 characters', async t => {
  const rejected = [
    'feat(dsbot-group-tree):',
    'feat(DSBOT): uppercase scope',
    'feat(dsbot_group_tree): underscore scope',
    'unknown: unknown commit type',
    'feat(dsbot-group-tree) missing colon',
    'feat(dsbot-group-tree): ',
    'feat:  double space after colon',
    'feat: ' + 'a'.repeat(67),
    'feat: 123456',
    'feat: add vertical drag handle.',
    'feat(dsbot-group-tree): 支持细线血缘树',
    'feat: add 中文 fallback',
    'feat: add handle（v1）',
    'feat: add emoji 😀',
    'feat(dsbot-sidebar-enhance): add drag handle\n\n补充中文说明',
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

test('release: pre-push hook accepts SemVer release tags and rejects checkpoint tags', async () => {
  assert.ok((await stat(prePushHook)).mode & 0o111)
  const fakeOid = '1'.repeat(40)
  const zeroOid = '0'.repeat(40)
  for (const validTag of ['v0.1.0', 'v1.2.3', 'v0.2.0-rc.1']) {
    const res = spawnSync(prePushHook, ['origin', 'https://example.invalid/repo.git'], {
      input: `refs/tags/${validTag} ${fakeOid} refs/tags/${validTag} ${zeroOid}\n`,
      encoding: 'utf8',
    })
    assert.equal(res.status, 0, `${validTag}: ${res.stderr}`)
  }
  for (const invalidTag of ['sidebar-enhance-r50', 'se-sj-v3-y15', '0.1.0', 'fix-20261202', 'v0.1']) {
    const res = spawnSync(prePushHook, ['origin', 'https://example.invalid/repo.git'], {
      input: `refs/tags/${invalidTag} ${fakeOid} refs/tags/${invalidTag} ${zeroOid}\n`,
      encoding: 'utf8',
    })
    assert.equal(res.status, 1, invalidTag)
    assert.match(res.stderr, /pre-push: tag/)
  }
})

test('release: hook, template, docs, and ignore rules enforce English commits cleanly', async () => {
  const [hookSource, prePushSource, templateSource, agentsDoc, contribEn, contribZh, ignore] = await Promise.all([
    readFile(hook, 'utf8'),
    readFile(prePushHook, 'utf8'),
    readFile(join(root, '.githooks/commit-template'), 'utf8'),
    readFile(join(root, 'AGENTS.md'), 'utf8'),
    readFile(join(root, 'CONTRIBUTING.md'), 'utf8'),
    readFile(join(root, 'CONTRIBUTING.zh-CN.md'), 'utf8'),
    readFile(join(root, '.gitignore'), 'utf8'),
  ])
  assert.doesNotMatch(hookSource, /\/Users\/|@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|npm install|git config/)
  assert.doesNotMatch(prePushSource, /\/Users\/|@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|npm install|git config/)
  assert.doesNotMatch(templateSource, /\/Users\/|@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)
  assert.doesNotMatch(agentsDoc, /<中文 subject>|Chinese Conventional Commit/)
  assert.doesNotMatch(contribEn, /<中文 subject>|in Chinese|Chinese Conventional Commit/)
  assert.doesNotMatch(contribZh, /<中文 subject>|使用中文|中文 Conventional Commit/)
  assert.match(ignore, /^\/\.trellis\/$/m)
  assert.doesNotMatch(ignore, /^!docs\/images\//m)
})

test('release: no bulky binary demo assets remain under docs/images', async () => {
  await assert.rejects(() => stat(join(root, 'docs/images')), { code: 'ENOENT' })
})

const documents = [
  'README.md', 'README.zh-CN.md', 'CONTRIBUTING.md', 'CONTRIBUTING.zh-CN.md',
  'packages/dsbot-sidebar-enhance/README.md', 'packages/dsbot-sidebar-enhance/README.zh-CN.md',
  'packages/dsbot-group-tree/README.md', 'packages/dsbot-group-tree/README.zh-CN.md',
  'packages/dsbot-todolist/README.md', 'packages/dsbot-todolist/README.zh-CN.md',
]

test('release: bilingual documents have symmetric headings and valid Markdown/image links', async () => {
  for (const document of documents) {
    const source = await readFile(join(root, document), 'utf8')
    assert.doesNotMatch(source, /127\.0\.0\.1|\/Users\/|~\/svc\/|i\.imgur|user-images\.githubusercontent/)
    assert.doesNotMatch(source, /<video\b/i, `${document}: raw <video> is blocked by GitHub CSP`)
    assert.doesNotMatch(source, /docs\/images\//, `${document}: stale local docs/images reference`)
    for (const line of source.split('\n')) {
      if (line.includes('user-attachments/assets/')) {
        assert.match(line, /^https:\/\/(?:gist\.)?github\.com\/user-attachments\/assets\/[0-9a-f-]{36}$/, `${document}: video attachment URL must stand alone on its own line`)
      }
    }
    const images = [...source.matchAll(/<img\s+([^>]+)>/g)].map(match => match[1])
    assert.ok(images.length > 0 || document.includes('CONTRIBUTING'))
    for (const attributes of images) {
      if (attributes.includes('shields.io')) {
        assert.match(attributes, /style=flat-square/)
        continue
      }
      assert.match(attributes, /\balt="[^"]+"/)
      assert.match(attributes, /\b(?:width|height)="\d+"/)
      const src = attributes.match(/\bsrc="([^"]+)"/)?.[1]
      assert.ok(src, `${document}: missing src`)
      assert.doesNotMatch(src, /\.(?:webm|mp4)(?:$|\?)/i, `${document}: video cannot render inside <img>`)
      if (/^https:\/\//i.test(src)) continue
      assert.ok(!isAbsolute(src), `${document}: ${src}`)
      assert.ok((await stat(resolve(root, dirname(document), src))).isFile())
    }
    const localLinks = [...source.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)]
      .map(match => match[1])
      .filter(link => !/^(?:[a-z]+:|#)/i.test(link))
    const imageLinks = [...source.matchAll(/<a href="([^"]+)"><img src="([^"]+)"/g)]
    assert.ok(imageLinks.length > 0 || document.includes('CONTRIBUTING'))
    for (const match of imageLinks) {
      assert.match(match[2], /style=flat-square/)
      if (!/^(?:[a-z]+:|#)/i.test(match[1])) localLinks.push(match[1])
    }
    for (const link of localLinks) {
      const target = resolve(root, dirname(document), link.split('#')[0])
      assert.ok((await stat(target)).isFile() || (await stat(target)).isDirectory(), `${document}: ${link}`)
    }
    if (document.includes('README')) {
      const nonBadgeImages = images.filter(attributes => !attributes.includes('shields.io'))
      if (nonBadgeImages.length > 0) {
        assert.doesNotMatch(nonBadgeImages[0], /loading="lazy"/)
        for (const attributes of nonBadgeImages.slice(1)) assert.match(attributes, /loading="lazy"/)
      }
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
