import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

const USERSCRIPT_SOURCE = readFileSync(new URL('../index.user.js', import.meta.url), 'utf8')

function createVoiceAndModalEnv({ initialStorage = {}, mobile = false } = {}) {
  const storageMap = new Map(Object.entries(initialStorage))
  const windowListeners = new Map()
  const docListeners = new Map()
  let currentSelection = ''
  const spawnedAudios = []
  let lastWidget = null

  class MockClassList {
    constructor(el) {
      this.el = el
      this._set = new Set()
    }
    syncFromString(str) {
      this._set = new Set(
        String(str || '')
          .split(/\s+/)
          .filter(Boolean),
      )
    }
    add(...names) {
      for (const n of names) this._set.add(n)
      this.el._className = Array.from(this._set).join(' ')
    }
    remove(...names) {
      for (const n of names) this._set.delete(n)
      this.el._className = Array.from(this._set).join(' ')
    }
    toggle(name, force) {
      const on = force === undefined ? !this._set.has(name) : Boolean(force)
      if (on) this._set.add(name)
      else this._set.delete(name)
      this.el._className = Array.from(this._set).join(' ')
      return on
    }
    contains(name) {
      return this._set.has(name)
    }
  }

  class MockAudio {
    constructor(src = '') {
      this.src = src
      this.currentSrc = src
      this.loop = false
      this.muted = false
      this.volume = 1
      this.paused = true
      this.currentTime = 0
      this.playCount = 0
      this.pauseCount = 0
      this.loadCount = 0
      this.listeners = new Map()
      spawnedAudios.push(this)
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, [])
      this.listeners.get(type).push(fn)
    }
    dispatchEvent(ev) {
      for (const fn of this.listeners.get(ev.type) || []) fn(ev)
    }
    play() {
      // Simulate real HTML5 Audio: calling play() while already playing is a no-op
      if (!this.paused) return Promise.resolve()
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
  }

  class MockElement {
    constructor(tagName) {
      this.tagName = tagName.toUpperCase()
      this.id = ''
      this._className = ''
      this.classList = new MockClassList(this)
      this.children = []
      this.parentNode = null
      this.style = {}
      this.dataset = {}
      this.attributes = new Map()
      this.listeners = new Map()
      this._innerHTML = ''
      this.textContent = ''
      this.value = ''
      this.checked = false
      this.title = ''
      this.href = ''
      this.target = ''
      this.rel = ''
      this.tabIndex = -1
      this.onclick = null
      this.onload = null
    }
    get className() {
      return this._className
    }
    set className(val) {
      this._className = String(val || '')
      this.classList.syncFromString(this._className)
    }
    get innerHTML() {
      return this._innerHTML
    }
    set innerHTML(html) {
      this._innerHTML = String(html)
      if (this.id === 'sakana-context-menu') {
        this.children = []
        const showBtn = new MockElement('button')
        showBtn.id = 'sakana-ctx-show'
        showBtn.className = 'sakana-ctx-item'
        const settingsBtn = new MockElement('button')
        settingsBtn.id = 'sakana-ctx-settings'
        settingsBtn.className = 'sakana-ctx-item'
        this.appendChild(showBtn)
        this.appendChild(settingsBtn)
      }
      if (this.id === 'sakana-modal-backdrop') {
        this.children = []
        const modal = new MockElement('div')
        modal.id = 'sakana-modal'
        this.appendChild(modal)

        const closeIcon = new MockElement('button')
        closeIcon.id = 'sakana-modal-close-icon'
        modal.appendChild(closeIcon)

        const groups = [
          ['displayMode', ['2', '1', '0']],
          ['voiceMode', ['standard', 'interrupt', 'overlap']],
          ['character', ['takina', 'chisato']],
        ]
        for (const [group, values] of groups) {
          for (const val of values) {
            const btn = new MockElement('button')
            btn.className = 'sakana-seg-btn'
            btn.dataset.group = group
            btn.dataset.value = val
            modal.appendChild(btn)
          }
        }

        const hint = new MockElement('div')
        hint.id = 'sakana-voice-hint'
        modal.appendChild(hint)

        const mutedToggle = new MockElement('input')
        mutedToggle.id = 'sakana-toggle-muted'
        modal.appendChild(mutedToggle)

        const collapsedToggle = new MockElement('input')
        collapsedToggle.id = 'sakana-toggle-collapsed'
        modal.appendChild(collapsedToggle)

        const cancelBtn = new MockElement('button')
        cancelBtn.id = 'sakana-setting-close-btn'
        modal.appendChild(cancelBtn)

        const saveBtn = new MockElement('button')
        saveBtn.id = 'sakana-setting-save-btn'
        modal.appendChild(saveBtn)
      }
    }
    appendChild(c) {
      c.parentNode = this
      this.children.push(c)
      return c
    }
    insertBefore(n, ref) {
      const i = this.children.indexOf(ref)
      n.parentNode = this
      if (i === -1) this.children.push(n)
      else this.children.splice(i, 0, n)
      return n
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v))
    }
    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null
    }
    addEventListener(type, fn, capture = false) {
      if (!this.listeners.has(type)) this.listeners.set(type, [])
      if (capture) this.listeners.get(type).unshift(fn)
      else this.listeners.get(type).push(fn)
    }
    dispatchEvent(event) {
      let stopped = false
      const ev = {
        target: this,
        preventDefault() {},
        stopImmediatePropagation() {
          stopped = true
        },
        ...event,
      }
      for (const fn of this.listeners.get(ev.type) || []) {
        fn(ev)
        if (stopped) return
      }
      if (ev.type === 'click' && typeof this.onclick === 'function') this.onclick(ev)
    }
    click() {
      this.dispatchEvent({ type: 'click', target: this })
    }
    _walk(pred, out = []) {
      for (const c of this.children) {
        if (pred(c)) out.push(c)
        c._walk(pred, out)
      }
      return out
    }
    getElementsByTagName(tag) {
      return this._walk((el) => el.tagName === tag.toUpperCase())
    }
    getElementsByClassName(cls) {
      return this._walk((el) => el.classList.contains(cls))
    }
    querySelectorAll(sel) {
      if (sel === 'audio') return this.getElementsByTagName('audio')
      if (sel === '.sakana-seg-btn') return this.getElementsByClassName('sakana-seg-btn')
      const groupMatch = sel.match(/^\[data-group="([^"]+)"\]$/)
      if (groupMatch) {
        return this._walk((el) => el.dataset.group === groupMatch[1])
      }
      return []
    }
  }

  const root = new MockElement('html')
  const head = new MockElement('head')
  const body = new MockElement('body')
  const dock = new MockElement('div')
  dock.id = 'dock'
  dock.appendChild(new MockElement('ul'))
  body.appendChild(dock)
  root.appendChild(head)
  root.appendChild(body)

  const document = {
    head,
    body,
    documentElement: root,
    createElement: (tag) =>
      tag.toLowerCase() === 'audio' ? new MockAudio() : new MockElement(tag),
    getElementById: (id) => root._walk((el) => el.id === id)[0] || null,
    getElementsByClassName: (cls) => root.getElementsByClassName(cls),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, [])
      docListeners.get(type).push(fn)
    },
    dispatchEvent: (ev) => {
      for (const fn of docListeners.get(ev.type) || []) fn(ev)
    },
  }

  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    dump: () => Object.fromEntries(storageMap.entries()),
  }

  const chars = {
    chisato: { audio: 'https://example.test/chinanago.mp3' },
    takina: { audio: 'https://example.test/sakana.mp3' },
  }

  class MockSakanaWidget {
    constructor(opts = {}) {
      this._options = { character: 'takina', size: 200, ...opts }
      this._char = this._options.character
      this._audio = chars[this._char].audio
      this._state = { r: 20, y: 2 } // satisfies Takina trigger condition
      this._domAudio = new MockAudio(this._audio)
      this._domImage = new MockElement('div')
      this._domCtrl = new MockElement('div')
      this._domCtrl.className = 'sakana-widget-ctrl'
      this._domCtrlPerson = new MockElement('div')
      this._domCtrlPerson.className = 'sakana-widget-ctrl-item'
      this._domCtrlMagic = new MockElement('div')
      this._domCtrlMagic.className = 'sakana-widget-ctrl-item'
      const gh = new MockElement('a')
      gh.className = 'sakana-widget-ctrl-item'
      gh.href = '//github.com/dsrkafuu/sakana-widget'
      this._domCtrlClose = new MockElement('div')
      this._domCtrlClose.className = 'sakana-widget-ctrl-item'
      this._domCtrl.appendChild(this._domCtrlPerson)
      this._domCtrl.appendChild(this._domCtrlMagic)
      this._domCtrl.appendChild(gh)
      this._domCtrl.appendChild(this._domCtrlClose)

      this._playAudio = () => {
        if (this._domAudio) this._domAudio.play()
      }
      this.setCharacter = (name) => {
        this._char = name
        this._audio = chars[name].audio
        this._domAudio.src = this._audio
        this._domAudio.currentSrc = this._audio
        this._domAudio.load()
        return this
      }
      this.unmount = () => this
      this.mount = (sel) => {
        const target = document.getElementById(sel.replace(/^#/, ''))
        target.appendChild(this._domCtrl)
        lastWidget = this
        return this
      }
    }
    static getCharacter(name) {
      return chars[name] || null
    }
    static getCharacters() {
      return { ...chars }
    }
  }

  const loc = { href: 'https://bgm.tv/', reload() {} }
  const windowObj = {
    location: loc,
    parent: { location: loc },
    innerWidth: 1280,
    innerHeight: 800,
    getSelection: () => ({ toString: () => currentSelection }),
    matchMedia: () => ({ matches: mobile, addEventListener() {} }),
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
    spawnedAudios,
    setSelection: (text) => {
      currentSelection = String(text || '')
    },
    getWidget: () => lastWidget,
    async boot() {
      vm.runInNewContext(USERSCRIPT_SOURCE, {
        window: windowObj,
        document,
        localStorage,
        Audio: MockAudio,
        SakanaWidget: MockSakanaWidget,
        alert: () => {},
        setTimeout: (fn) => {
          return 1
        },
        clearTimeout: () => {},
        console,
      })
      await new Promise((r) => setImmediate(r))
      body.getElementsByTagName('script')[0].onload()
    },
  }
}

describe('voice modes (standard / interrupt / overlap) and redesigned settings modal', () => {
  it('restarts audio from 0ms on rapid flicks in interrupt mode while standard mode lets current clip finish', async () => {
    // Standard mode: second trigger while playing is a no-op
    const stdEnv = createVoiceAndModalEnv({
      initialStorage: { BangumiSakanaWidget_voiceMode: '"standard"' },
    })
    await stdEnv.boot()
    const wStd = stdEnv.getWidget()
    wStd._playAudio()
    wStd._domAudio.currentTime = 0.45
    wStd._playAudio()
    assert.equal(wStd._domAudio.playCount, 1)
    assert.equal(wStd._domAudio.currentTime, 0.45)

    // Interrupt mode (鬼畜打断): pauses, resets currentTime=0, and replays immediately!
    const intEnv = createVoiceAndModalEnv({
      initialStorage: { BangumiSakanaWidget_voiceMode: '"interrupt"' },
    })
    await intEnv.boot()
    const wInt = intEnv.getWidget()
    wInt._playAudio()
    assert.equal(wInt._domAudio.playCount, 1)
    wInt._domAudio.currentTime = 0.35
    wInt._playAudio()
    assert.equal(wInt._domAudio.playCount, 2)
    assert.equal(wInt._domAudio.currentTime, 0)
    wInt._domAudio.currentTime = 0.2
    wInt._playAudio()
    assert.equal(wInt._domAudio.playCount, 3)
    assert.equal(wInt._domAudio.currentTime, 0)
  })

  it('spawns capped concurrent Audio instances in overlap mode and silences all immediately on mute', async () => {
    const env = createVoiceAndModalEnv({
      initialStorage: { BangumiSakanaWidget_voiceMode: '"overlap"' },
    })
    await env.boot()
    const w = env.getWidget()
    const initialCount = env.spawnedAudios.length

    // Trigger 8 rapid flicks -> spawns 8 clones total, capping active concurrent instances at 6
    for (let i = 0; i < 8; i += 1) {
      w._playAudio()
    }
    const clones = env.spawnedAudios.slice(initialCount)
    assert.equal(clones.length, 8)
    // First 2 oldest clones were evicted/paused to stay within max 6 cap
    assert.equal(clones[0].paused, true)
    assert.equal(clones[1].paused, true)
    // Latest 6 clones are actively playing concurrently
    for (let i = 2; i < 8; i += 1) {
      assert.equal(clones[i].paused, false)
      assert.equal(clones[i].playCount, 1)
    }

    // Muting immediately silences and pauses ALL active overlap clones
    env.document.getElementById('sakana-mute-btn').click()
    for (const clone of clones) {
      assert.equal(clone.muted, true)
      assert.equal(clone.paused, true)
    }
  })

  it('opens redesigned modal, updates segmented controls & switches, persists on Save, discards on Cancel/ESC, and syncs voiceMode across tabs', async () => {
    const env = createVoiceAndModalEnv()
    await env.boot()

    const backdrop = env.document.getElementById('sakana-modal-backdrop')
    const segButtons = backdrop.querySelectorAll('.sakana-seg-btn')
    const getSeg = (group, value) =>
      segButtons.find((b) => b.dataset.group === group && b.dataset.value === value)

    // Open modal
    env.document.getElementById('sakana-setting-btn').click()
    assert.equal(backdrop.style.display, 'flex')
    assert.equal(backdrop.dataset.open, 'true')

    // Change draft to interrupt + chisato, then press Escape -> must discard changes
    getSeg('voiceMode', 'interrupt').click()
    assert.equal(
      env.document.getElementById('sakana-voice-hint').textContent,
      '连续拨动时立即打断并重头播放',
    )
    getSeg('character', 'chisato').click()
    env.windowObj.dispatchEvent({ type: 'keydown', key: 'Escape' })
    assert.equal(backdrop.style.display, 'none')
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_voiceMode'), '"standard"')
    assert.equal(env.getWidget()._char, 'takina')

    // Open again, select interrupt + chisato + mute switch ON, click Save -> persists & applies live!
    env.document.getElementById('sakana-setting-btn').click()
    getSeg('voiceMode', 'interrupt').click()
    getSeg('character', 'chisato').click()
    const mutedSwitch = env.document.getElementById('sakana-toggle-muted')
    mutedSwitch.checked = true
    mutedSwitch.dispatchEvent({ type: 'change' })
    env.document.getElementById('sakana-setting-save-btn').click()

    assert.equal(backdrop.style.display, 'none')
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_voiceMode'), '"interrupt"')
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_character'), '"chisato"')
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_muted'), 'true')
    assert.equal(env.getWidget()._char, 'chisato')
    assert.equal(
      env.document.getElementById('sakana-mute-btn').getAttribute('aria-pressed'),
      'true',
    )

    // Cross-tab sync updates voiceMode
    env.windowObj.dispatchEvent({
      type: 'storage',
      key: 'BangumiSakanaWidget_voiceMode',
      newValue: '"overlap"',
    })
    assert.equal(env.document.getElementById('sakana-widget').dataset.voiceMode, 'overlap')
  })

  it('never injects #show-sakana-widget-btn into #dock, avoids slop copy, and shows blank-area contextmenu only when hidden', async () => {
    // Verify zero slop copy in script, README, and v0.0.5 release notes
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
    const rel005 = readFileSync(new URL('../docs/RELEASE-v0.0.5.md', import.meta.url), 'utf8')
    for (const content of [USERSCRIPT_SOURCE, readme, rel005]) {
      assert.doesNotMatch(content, /哈-哈-Hello/)
    }

    const env = createVoiceAndModalEnv()
    await env.boot()

    // Never injects tacky text link into Bangumi #dock
    assert.equal(env.document.getElementById('show-sakana-widget-btn'), null)
    const dockUl = env.document.getElementById('dock').getElementsByTagName('ul')[0]
    assert.equal(dockUl.children.length, 0)

    const ctxMenu = env.document.getElementById('sakana-context-menu')
    const fireContextMenu = (target) => {
      let prevented = false
      env.document.dispatchEvent({
        type: 'contextmenu',
        target,
        clientX: 240,
        clientY: 180,
        preventDefault() {
          prevented = true
        },
      })
      return prevented
    }

    // When widget is visible, right-clicking blank body must NOT be intercepted
    assert.equal(fireContextMenu(env.document.body), false)
    assert.equal(ctxMenu.style.display, 'none')

    // Hide widget via × collapse
    env.document.getElementById('sakana-collapse-btn').click()
    assert.equal(env.document.getElementById('sakana-widget').style.display, 'none')

    // Right-clicking links, inputs, or selected text must NOT be intercepted even when hidden
    const linkEl = env.document.createElement('a')
    env.document.body.appendChild(linkEl)
    assert.equal(fireContextMenu(linkEl), false)
    assert.equal(ctxMenu.style.display, 'none')

    const inputEl = env.document.createElement('input')
    env.document.body.appendChild(inputEl)
    assert.equal(fireContextMenu(inputEl), false)
    assert.equal(ctxMenu.style.display, 'none')

    env.setSelection('selected text')
    assert.equal(fireContextMenu(env.document.body), false)
    assert.equal(ctxMenu.style.display, 'none')
    env.setSelection('')

    // Right-clicking blank body when hidden opens #sakana-context-menu
    assert.equal(fireContextMenu(env.document.body), true)
    assert.equal(ctxMenu.style.display, 'flex')
    assert.equal(ctxMenu.dataset.open, 'true')

    // Clicking "打开石蒜设置" closes context menu and opens settings modal
    env.document.getElementById('sakana-ctx-settings').click()
    assert.equal(ctxMenu.style.display, 'none')
    assert.equal(env.document.getElementById('sakana-modal-backdrop').style.display, 'flex')
    env.windowObj.dispatchEvent({ type: 'keydown', key: 'Escape' })

    // Re-open context menu on blank body, click "显示石蒜小插件" -> restores widget & persists
    assert.equal(fireContextMenu(env.document.body), true)
    env.document.getElementById('sakana-ctx-show').click()
    assert.equal(env.document.getElementById('sakana-widget').style.display, 'block')
    assert.equal(ctxMenu.style.display, 'none')
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_collapsed'), 'false')
  })
})
