#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../../../..')
const USERSCRIPT_PATH = path.join(REPO_ROOT, 'index.user.js')

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const key = token.slice(2)
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) {
        args[key] = true
      } else {
        args[key] = next
        i += 1
      }
    } else {
      args._.push(token)
    }
  }
  return args
}

function readUserScriptHeader() {
  const src = readFileSync(USERSCRIPT_PATH, 'utf8')
  const name = src.match(/\/\/\s*@name\s+(.+)/)?.[1]?.trim() || null
  const version = src.match(/\/\/\s*@version\s+(.+)/)?.[1]?.trim() || null
  const matches = Array.from(src.matchAll(/\/\/\s*@match\s+(.+)/g)).map((m) => m[1].trim())
  return { src, name, version, matches }
}

function buildFixtureHtml(version) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>Bangumi Fixture (${version})</title>
</head>
<body>
  <div id="dock"><ul><li><a href="/">Bangumi Fixture</a></li></ul></div>
  <main><h1>Bangumi Sakana Widget Local Fixture</h1></main>
  <script src="/index.user.js"></script>
</body>
</html>`
}

function runServer(port, runDir) {
  const { src, version } = readUserScriptHeader()
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    if (url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: true, userscript: 'index.user.js', version, pid: process.pid }))
      return
    }
    if (url.pathname === '/index.user.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' })
      res.end(src)
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(buildFixtureHtml(version))
  })

  server.listen(port, '127.0.0.1', () => {
    const addr = server.address()
    const state = {
      ready: true,
      pid: process.pid,
      port: addr.port,
      url: `http://127.0.0.1:${addr.port}/`,
      healthUrl: `http://127.0.0.1:${addr.port}/health`,
      version,
    }
    mkdirSync(runDir, { recursive: true })
    writeFileSync(path.join(runDir, 'server.json'), JSON.stringify(state, null, 2))
    writeFileSync(path.join(runDir, 'server.pid'), String(process.pid))
  })

  process.on('SIGTERM', () => server.close(() => process.exit(0)))
  process.on('SIGINT', () => server.close(() => process.exit(0)))
}

async function cmdLaunch(args) {
  const runDir = path.resolve(args['run-dir'] || `/tmp/verify-sakana-${Date.now()}`)
  const port = Number(args.port || 0)
  mkdirSync(runDir, { recursive: true })

  const child = spawn(
    process.execPath,
    [fileURLToPath(import.meta.url), '_serve', '--run-dir', runDir, '--port', String(port)],
    { detached: true, stdio: 'ignore' },
  )
  child.unref()

  const statePath = path.join(runDir, 'server.json')
  for (let i = 0; i < 40; i += 1) {
    if (existsSync(statePath)) {
      const state = JSON.parse(readFileSync(statePath, 'utf8'))
      const res = await fetch(state.healthUrl)
      if (res.ok) {
        console.log(JSON.stringify({ ...state, runDir }, null, 2))
        return
      }
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`Timed out waiting for fixture server in ${runDir}`)
}

async function cmdDoctor(args) {
  const { name, version, matches } = readUserScriptHeader()
  assert.ok(name && version && matches.length > 0, 'Missing UserScript metadata headers')
  execFileSync(process.execPath, ['--check', USERSCRIPT_PATH], { stdio: 'pipe' })
  const testOut = execFileSync(
    process.execPath,
    [
      '--test',
      path.join(REPO_ROOT, 'tests/mute-button.test.js'),
      path.join(REPO_ROOT, 'tests/visibility-and-mobile.test.js'),
      path.join(REPO_ROOT, 'tests/voice-and-modal.test.js'),
    ],
    { encoding: 'utf8' },
  )

  const report = {
    ok: true,
    userscript: { path: USERSCRIPT_PATH, name, version, matches },
    unitTests: { passed: true, summary: testOut.split('\n').filter((l) => l.includes('ℹ')).join(' | ') },
    fixtureServer: null,
  }

  if (args['run-dir']) {
    const statePath = path.join(path.resolve(args['run-dir']), 'server.json')
    assert.ok(existsSync(statePath), `Missing server.json in ${args['run-dir']}`)
    const state = JSON.parse(readFileSync(statePath, 'utf8'))
    const res = await fetch(state.healthUrl)
    assert.equal(res.status, 200)
    const health = await res.json()
    assert.equal(health.version, version)
    report.fixtureServer = { ...state, healthStatus: res.status, versionMatched: true }
  }

  console.log(JSON.stringify(report, null, 2))
}

function createHarness(userscriptSource, { initialStorage = {}, mobile = false } = {}) {
  const storageMap = new Map(Object.entries(initialStorage))
  const windowListeners = new Map()
  const alerts = []
  let lastWidget = null

  class ClassList {
    constructor(el) {
      this.el = el
      this.set = new Set()
    }
    sync(s) {
      this.set = new Set(String(s || '').split(/\s+/).filter(Boolean))
    }
    add(...names) {
      for (const n of names) this.set.add(n)
      this.el._className = Array.from(this.set).join(' ')
    }
    remove(...names) {
      for (const n of names) this.set.delete(n)
      this.el._className = Array.from(this.set).join(' ')
    }
    toggle(name, force) {
      const on = force === undefined ? !this.set.has(name) : Boolean(force)
      if (on) this.set.add(name)
      else this.set.delete(name)
      this.el._className = Array.from(this.set).join(' ')
      return on
    }
    contains(name) {
      return this.set.has(name)
    }
  }

  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase()
      this.id = ''
      this._className = ''
      this.classList = new ClassList(this)
      this.children = []
      this.parentNode = null
      this.style = {}
      this.dataset = {}
      this.attrs = new Map()
      this.listeners = new Map()
      this._innerHTML = ''
      this.textContent = ''
      this.value = ''
      this.title = ''
      this.tabIndex = -1
      this.onclick = null
      this.onload = null
      if (this.tagName === 'AUDIO') {
        this.muted = false
        this.volume = 1
        this.paused = true
        this.currentTime = 0
        this.playCount = 0
        this.pauseCount = 0
        this.loadCount = 0
      }
    }
    get className() {
      return this._className
    }
    set className(v) {
      this._className = String(v || '')
      this.classList.sync(this._className)
    }
    get innerHTML() {
      return this._innerHTML
    }
    set innerHTML(html) {
      this._innerHTML = String(html)
      if (this.id === 'sakana-modal-backdrop') {
        this.children = []
        const modal = new El('div')
        modal.id = 'sakana-modal'
        this.appendChild(modal)
        for (const [group, values] of [
          ['displayMode', ['2', '1', '0']],
          ['voiceMode', ['standard', 'interrupt', 'overlap']],
          ['character', ['takina', 'chisato']],
        ]) {
          for (const val of values) {
            const btn = new El('button')
            btn.className = 'sakana-seg-btn'
            btn.dataset.group = group
            btn.dataset.value = val
            modal.appendChild(btn)
          }
        }
        const hint = new El('div')
        hint.id = 'sakana-voice-hint'
        modal.appendChild(hint)
        const mutedToggle = new El('input')
        mutedToggle.id = 'sakana-toggle-muted'
        modal.appendChild(mutedToggle)
        const collapsedToggle = new El('input')
        collapsedToggle.id = 'sakana-toggle-collapsed'
        modal.appendChild(collapsedToggle)
        const save = new El('button')
        save.id = 'sakana-setting-save-btn'
        const close = new El('button')
        close.id = 'sakana-setting-close-btn'
        modal.appendChild(save)
        modal.appendChild(close)
      }
    }
    appendChild(c) {
      c.parentNode = this
      this.children.push(c)
      return c
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v))
    }
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, [])
      this.listeners.get(type).push(fn)
    }
    dispatchEvent(ev) {
      if (ev.type === 'click' && typeof this.onclick === 'function') this.onclick(ev)
      for (const fn of this.listeners.get(ev.type) || []) fn(ev)
    }
    click() {
      this.dispatchEvent({ type: 'click', preventDefault() {} })
    }
    play() {
      this.paused = false
      this.playCount += 1
      this.dispatchEvent({ type: 'play' })
      return Promise.resolve()
    }
    pause() {
      this.paused = true
      this.pauseCount += 1
    }
    load() {
      this.loadCount += 1
    }
    walk(pred, acc = []) {
      for (const c of this.children) {
        if (pred(c)) acc.push(c)
        c.walk(pred, acc)
      }
      return acc
    }
    getElementsByTagName(t) {
      return this.walk((el) => el.tagName === t.toUpperCase())
    }
    getElementsByClassName(c) {
      return this.walk((el) => el.classList.contains(c))
    }
    querySelectorAll(sel) {
      if (sel === 'audio') return this.getElementsByTagName('audio')
      if (sel === '.sakana-seg-btn') return this.getElementsByClassName('sakana-seg-btn')
      const m = sel.match(/^\[data-group="([^"]+)"\]$/)
      if (m) return this.walk((el) => el.dataset.group === m[1])
      return []
    }
  }

  const root = new El('html')
  const head = new El('head')
  const body = new El('body')
  const dock = new El('div')
  dock.id = 'dock'
  dock.appendChild(new El('ul'))
  body.appendChild(dock)
  root.appendChild(head)
  root.appendChild(body)

  const document = {
    head,
    body,
    createElement: (t) => new El(t),
    getElementById: (id) => root.walk((el) => el.id === id)[0] || null,
    getElementsByClassName: (cls) => root.getElementsByClassName(cls),
    querySelectorAll: (sel) => {
      if (sel === '#sakana-widget audio') {
        const w = document.getElementById('sakana-widget')
        return w ? w.getElementsByTagName('audio') : []
      }
      return []
    },
  }

  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    dump: () => Object.fromEntries(storageMap.entries()),
  }

  const chars = {
    takina: { audio: 'https://cdn.example/sakana.mp3' },
    chisato: { audio: 'https://cdn.example/chinanago.mp3' },
  }

  class MockSakanaWidget {
    constructor(opts = {}) {
      this._char = opts.character || 'takina'
      this._domAudio = document.createElement('audio')
      this._domAudio.src = chars[this._char]?.audio || ''
      this._domCtrl = document.createElement('div')
      this._domCtrl.className = 'sakana-widget-ctrl'
      this._playAudio = () => this._domAudio.play()
      this.setCharacter = (name) => {
        this._char = name
        this._domAudio.src = chars[name]?.audio || ''
        this._domAudio.load()
        return this
      }
      this.mount = (sel) => {
        const target = document.getElementById(sel.replace(/^#/, ''))
        target.appendChild(this._domAudio)
        target.appendChild(this._domCtrl)
        lastWidget = this
        return this
      }
    }
    static getCharacter(name) {
      return chars[name] || null
    }
    static registerCharacter(name, def) {
      chars[name] = def
    }
  }

  const loc = { href: 'https://bgm.tv/', reloaded: false, reload() { this.reloaded = true } }
  const windowObj = {
    location: loc,
    parent: { location: loc },
    matchMedia: () => ({ matches: mobile }),
    addEventListener: (type, fn) => {
      if (!windowListeners.has(type)) windowListeners.set(type, [])
      windowListeners.get(type).push(fn)
    },
    dispatchEvent: (ev) => {
      for (const fn of windowListeners.get(ev.type) || []) fn(ev)
    },
  }

  return {
    document,
    localStorage,
    windowObj,
    alerts,
    location: loc,
    getWidget: () => lastWidget,
    async boot() {
      vm.runInNewContext(userscriptSource, {
        window: windowObj,
        document,
        localStorage,
        SakanaWidget: MockSakanaWidget,
        alert: (m) => alerts.push(m),
        setTimeout: () => 1,
        clearTimeout: () => {},
        console,
      })
      await new Promise((r) => setImmediate(r))
      body.getElementsByTagName('script')[0].onload()
    },
  }
}

async function cmdDrive(args) {
  const feature = args._[1] || 'all'
  const evidenceDir = path.resolve(args['evidence-dir'] || path.join(REPO_ROOT, 'verification-evidence', 'latest'))
  mkdirSync(evidenceDir, { recursive: true })

  let userscriptSource = readFileSync(USERSCRIPT_PATH, 'utf8')
  let fixtureFetchedFrom = 'local-file'
  if (args['run-dir']) {
    const state = JSON.parse(readFileSync(path.join(path.resolve(args['run-dir']), 'server.json'), 'utf8'))
    const res = await fetch(`${state.url}index.user.js`)
    assert.equal(res.status, 200)
    userscriptSource = await res.text()
    fixtureFetchedFrom = `${state.url}index.user.js`
  }

  const steps = []

  if (feature === 'mute-toggle' || feature === 'all') {
    const h = createHarness(userscriptSource)
    await h.boot()
    const btn = h.document.getElementById('sakana-mute-btn')
    const w = h.getWidget()
    w._playAudio()
    const beforeMute = {
      ariaPressed: btn.getAttribute('aria-pressed'),
      ariaLabel: btn.getAttribute('aria-label'),
      audioMuted: w._domAudio.muted,
      audioPaused: w._domAudio.paused,
      playCount: w._domAudio.playCount,
    }
    btn.click()
    w._playAudio()
    const afterMute = {
      ariaPressed: btn.getAttribute('aria-pressed'),
      ariaLabel: btn.getAttribute('aria-label'),
      title: btn.title,
      audioMuted: w._domAudio.muted,
      audioPaused: w._domAudio.paused,
      playCount: w._domAudio.playCount,
      storedMuted: h.localStorage.getItem('BangumiSakanaWidget_muted'),
    }
    assert.equal(afterMute.ariaPressed, 'true')
    assert.equal(afterMute.audioMuted, true)
    assert.equal(afterMute.audioPaused, true)
    assert.equal(afterMute.playCount, beforeMute.playCount)
    assert.equal(afterMute.storedMuted, 'true')

    w.setCharacter('chisato')
    assert.equal(w._domAudio.muted, true)

    btn.click()
    w._playAudio()
    assert.equal(btn.getAttribute('aria-pressed'), 'false')
    assert.equal(w._domAudio.muted, false)
    assert.equal(w._domAudio.playCount, beforeMute.playCount + 1)

    steps.push({
      feature: 'mute-toggle',
      passed: true,
      beforeMute,
      afterMute,
      afterCharacterSwitchMuted: true,
      afterUnmutePlayCount: w._domAudio.playCount,
    })
  }

  if (feature === 'persistence-sync' || feature === 'all') {
    const first = createHarness(userscriptSource)
    await first.boot()
    first.document.getElementById('sakana-mute-btn').click()
    const persisted = first.localStorage.dump()

    const reloaded = createHarness(userscriptSource, { initialStorage: persisted })
    await reloaded.boot()
    const btn2 = reloaded.document.getElementById('sakana-mute-btn')
    const w2 = reloaded.getWidget()
    assert.equal(btn2.getAttribute('aria-pressed'), 'true')
    assert.equal(w2._domAudio.muted, true)

    reloaded.windowObj.dispatchEvent({
      type: 'storage',
      key: 'BangumiSakanaWidget_muted',
      newValue: 'false',
    })
    assert.equal(btn2.getAttribute('aria-pressed'), 'false')
    assert.equal(w2._domAudio.muted, false)

    steps.push({
      feature: 'persistence-sync',
      passed: true,
      persistedStorage: persisted,
      restoredMutedOnReload: true,
      crossTabUnmuteSynced: true,
    })
  }

  if (feature === 'settings-modal' || feature === 'all') {
    const h = createHarness(userscriptSource)
    await h.boot()
    const settingBtn = h.document.getElementById('sakana-setting-btn')
    const backdrop = h.document.getElementById('sakana-modal-backdrop')
    settingBtn.click()
    assert.equal(backdrop.style.display, 'flex')
    const segBtns = backdrop.querySelectorAll('.sakana-seg-btn')
    segBtns.find((b) => b.dataset.group === 'displayMode' && b.dataset.value === '0').click()
    segBtns.find((b) => b.dataset.group === 'voiceMode' && b.dataset.value === 'interrupt').click()
    h.document.getElementById('sakana-setting-save-btn').click()
    assert.equal(h.localStorage.getItem('BangumiSakanaWidget_displayMode'), '"0"')
    assert.equal(h.localStorage.getItem('BangumiSakanaWidget_voiceMode'), '"interrupt"')
    assert.equal(backdrop.style.display, 'none')

    steps.push({
      feature: 'settings-modal',
      passed: true,
      savedDisplayMode: h.localStorage.getItem('BangumiSakanaWidget_displayMode'),
      savedVoiceMode: h.localStorage.getItem('BangumiSakanaWidget_voiceMode'),
    })
  }

  const proof = {
    verifiedAt: new Date().toISOString(),
    feature,
    fixtureFetchedFrom,
    liveBangumiSessionVerified: false,
    note: 'Verified against local Bangumi fixture host serving repo index.user.js; live bgm.tv verification requires a logged-in Bangumi browser session.',
    steps,
  }
  const proofPath = path.join(evidenceDir, 'proof.json')
  writeFileSync(proofPath, JSON.stringify(proof, null, 2))
  console.log(JSON.stringify({ ok: true, proofPath, stepsCount: steps.length }, null, 2))
}

function cmdCleanup(args) {
  const runDir = path.resolve(args['run-dir'] || '')
  if (!args['run-dir'] || !existsSync(runDir)) {
    console.log(JSON.stringify({ ok: true, cleaned: false, reason: 'run-dir not found' }))
    return
  }
  const pidPath = path.join(runDir, 'server.pid')
  let killedPid = null
  if (existsSync(pidPath)) {
    const pid = Number(readFileSync(pidPath, 'utf8').trim())
    if (Number.isInteger(pid) && pid > 1) {
      try {
        process.kill(pid, 'SIGTERM')
        killedPid = pid
      } catch {
        // Already exited
      }
    }
  }
  rmSync(runDir, { recursive: true, force: true })
  console.log(JSON.stringify({ ok: true, cleaned: true, killedPid, removedRunDir: runDir }))
}

const args = parseArgs(process.argv.slice(2))
const cmd = args._[0]

if (cmd === '_serve') {
  runServer(Number(args.port || 0), path.resolve(args['run-dir']))
} else if (cmd === 'launch') {
  await cmdLaunch(args)
} else if (cmd === 'doctor') {
  await cmdDoctor(args)
} else if (cmd === 'drive') {
  await cmdDrive(args)
} else if (cmd === 'cleanup') {
  cmdCleanup(args)
} else {
  console.error('Usage: verify-sakana.mjs <launch|doctor|drive|cleanup> [options]')
  process.exit(1)
}
