import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

const USERSCRIPT_SOURCE = readFileSync(new URL('../index.user.js', import.meta.url), 'utf8')

function createMockDomEnv({ initialStorage = {}, mobile = false } = {}) {
  const storageMap = new Map(Object.entries(initialStorage))
  const windowListeners = new Map()
  const alerts = []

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
      const shouldAdd = force === undefined ? !this._set.has(name) : Boolean(force)
      if (shouldAdd) this._set.add(name)
      else this._set.delete(name)
      this.el._className = Array.from(this._set).join(' ')
      return shouldAdd
    }
    contains(name) {
      return this._set.has(name)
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
        this.src = ''
      }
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
      // Parse minimal IDs needed for modal controls
      if (this.id === 'sakana-modal') {
        this.children = []
        const select = new MockElement('select')
        select.id = 'displayMode'
        const saveBtn = new MockElement('a')
        saveBtn.id = 'sakana-setting-save-btn'
        const closeBtn = new MockElement('a')
        closeBtn.id = 'sakana-setting-close-btn'
        this.appendChild(select)
        this.appendChild(saveBtn)
        this.appendChild(closeBtn)
      }
    }

    appendChild(child) {
      if (child.parentNode) {
        child.parentNode.children = child.parentNode.children.filter((c) => c !== child)
      }
      child.parentNode = this
      this.children.push(child)
      return child
    }

    setAttribute(name, value) {
      this.attributes.set(name, String(value))
    }

    getAttribute(name) {
      return this.attributes.has(name) ? this.attributes.get(name) : null
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, [])
      this.listeners.get(type).push(fn)
    }

    dispatchEvent(event) {
      if (event.type === 'click' && typeof this.onclick === 'function') {
        this.onclick(event)
      }
      for (const fn of this.listeners.get(event.type) || []) {
        fn(event)
      }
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

    _walk(predicate, out = []) {
      for (const child of this.children) {
        if (predicate(child)) out.push(child)
        child._walk(predicate, out)
      }
      return out
    }

    getElementsByTagName(tag) {
      const upper = tag.toUpperCase()
      return this._walk((el) => el.tagName === upper)
    }

    getElementsByClassName(cls) {
      return this._walk((el) => el.classList.contains(cls))
    }

    querySelectorAll(selector) {
      if (selector === 'audio') {
        return this.getElementsByTagName('audio')
      }
      return []
    }
  }

  const root = new MockElement('html')
  const head = new MockElement('head')
  const body = new MockElement('body')
  root.appendChild(head)
  root.appendChild(body)

  const dock = new MockElement('div')
  dock.id = 'dock'
  const dockUl = new MockElement('ul')
  dock.appendChild(dockUl)
  body.appendChild(dock)

  const document = {
    head,
    body,
    createElement: (tag) => new MockElement(tag),
    getElementById: (id) => root._walk((el) => el.id === id)[0] || null,
    getElementsByClassName: (cls) => root.getElementsByClassName(cls),
    querySelectorAll: (selector) => {
      if (selector === '#sakana-widget audio') {
        const widget = document.getElementById('sakana-widget')
        return widget ? widget.getElementsByTagName('audio') : []
      }
      return []
    },
  }

  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  }

  let lastWidgetInstance = null
  const registeredCharacters = {
    takina: { audio: 'https://example.test/sakana.mp3' },
    chisato: { audio: 'https://example.test/chinanago.mp3' },
  }

  class MockSakanaWidget {
    constructor(options = {}) {
      this._options = { character: 'takina', allowAudio: true, ...options }
      this._char = this._options.character
      this._audio = registeredCharacters[this._char]?.audio || ''
      this._domAudio = document.createElement('audio')
      this._domAudio.src = this._audio
      this._domCtrl = document.createElement('div')
      this._domCtrl.className = 'sakana-widget-ctrl'
      this.rawPlayCalls = 0

      this._playAudio = () => {
        this.rawPlayCalls += 1
        if (this._domAudio) {
          this._domAudio.play()
        }
      }

      this.setCharacter = (name) => {
        this._char = name
        this._audio = registeredCharacters[name]?.audio || ''
        if (this._domAudio) {
          this._domAudio.src = this._audio
          this._domAudio.load()
        }
        return this
      }

      this.mount = (selector) => {
        const target =
          typeof selector === 'string' && selector.startsWith('#')
            ? document.getElementById(selector.slice(1))
            : selector
        target.appendChild(this._domAudio)
        target.appendChild(this._domCtrl)
        lastWidgetInstance = this
        return this
      }
    }

    static getCharacter(name) {
      return registeredCharacters[name] || null
    }

    static registerCharacter(name, def) {
      registeredCharacters[name] = def
    }
  }

  const locationObj = {
    href: 'https://bgm.tv/',
    reloadCalled: false,
    reload() {
      this.reloadCalled = true
    },
  }
  const windowObj = {
    location: locationObj,
    parent: { location: locationObj },
    matchMedia: () => ({ matches: mobile }),
    addEventListener: (type, fn) => {
      if (!windowListeners.has(type)) windowListeners.set(type, [])
      windowListeners.get(type).push(fn)
    },
    dispatchEvent: (event) => {
      for (const fn of windowListeners.get(event.type) || []) {
        fn(event)
      }
    },
  }

  const sandbox = {
    window: windowObj,
    document,
    localStorage,
    SakanaWidget: MockSakanaWidget,
    alert: (msg) => alerts.push(msg),
    console,
  }

  return {
    sandbox,
    document,
    localStorage,
    windowObj,
    alerts,
    getWidget: () => lastWidgetInstance,
    async boot() {
      vm.runInNewContext(USERSCRIPT_SOURCE, sandbox)
      // Wait for async IIFE microtasks to complete
      await new Promise((resolve) => setImmediate(resolve))
      const scriptEl = body.getElementsByTagName('script')[0]
      assert.ok(scriptEl, 'widget script element should be appended')
      scriptEl.onload()
    },
  }
}

describe('bangumi-sakana-widget mute button', () => {
  it('defaults to unmuted, toggles cleanly on click, and persists to localStorage', async () => {
    const env = createMockDomEnv()
    await env.boot()

    const muteBtn = env.document.getElementById('sakana-mute-btn')
    const widget = env.getWidget()
    assert.ok(muteBtn, 'mute button should be mounted in control bar')
    assert.equal(env.alerts.length, 0, 'should never show placeholder alert')

    // Initial unmuted state
    assert.equal(muteBtn.getAttribute('role'), 'button')
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'false')
    assert.equal(muteBtn.getAttribute('aria-label'), '静音')
    assert.equal(muteBtn.dataset.muted, 'false')
    assert.equal(muteBtn.classList.contains('is-muted'), false)
    assert.equal(widget._domAudio.muted, false)
    assert.equal(widget._domAudio.volume, 1)
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_muted'), 'false')

    // Trigger playback while unmuted
    widget._playAudio()
    assert.equal(widget._domAudio.playCount, 1)
    assert.equal(widget._domAudio.paused, false)

    // Click to mute: immediately pauses & silences active audio
    muteBtn.click()
    assert.equal(env.alerts.length, 0)
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(muteBtn.getAttribute('aria-label'), '取消静音')
    assert.match(muteBtn.title, /已静音/)
    assert.equal(muteBtn.dataset.muted, 'true')
    assert.equal(muteBtn.classList.contains('is-muted'), true)
    assert.equal(widget._domAudio.muted, true)
    assert.equal(widget._domAudio.volume, 0)
    assert.equal(widget._domAudio.paused, true)
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_muted'), 'true')

    // Attempting to play audio while muted must not play
    widget._playAudio()
    assert.equal(widget._domAudio.playCount, 1)
    assert.equal(widget._domAudio.muted, true)

    // Click again to unmute
    muteBtn.click()
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'false')
    assert.equal(muteBtn.getAttribute('aria-label'), '静音')
    assert.equal(muteBtn.classList.contains('is-muted'), false)
    assert.equal(widget._domAudio.muted, false)
    assert.equal(widget._domAudio.volume, 1)
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_muted'), 'false')

    widget._playAudio()
    assert.equal(widget._domAudio.playCount, 2)
  })

  it('restores persisted muted state from localStorage on startup and stays muted across character switches', async () => {
    const env = createMockDomEnv({
      initialStorage: { BangumiSakanaWidget_muted: 'true' },
    })
    await env.boot()

    const muteBtn = env.document.getElementById('sakana-mute-btn')
    const widget = env.getWidget()

    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(muteBtn.dataset.muted, 'true')
    assert.equal(muteBtn.classList.contains('is-muted'), true)
    assert.equal(widget._domAudio.muted, true)
    assert.equal(widget._domAudio.volume, 0)

    // Switching characters reloads audio; mute must remain enforced
    widget.setCharacter('chisato')
    assert.equal(widget._domAudio.loadCount, 1)
    assert.equal(widget._domAudio.muted, true)
    assert.equal(widget._domAudio.volume, 0)

    // Even direct play() call on audio element is immediately silenced
    widget._domAudio.play()
    assert.equal(widget._domAudio.muted, true)
    assert.equal(widget._domAudio.paused, true)
  })

  it('supports keyboard activation (Enter/Space) and cross-tab storage synchronization', async () => {
    const env = createMockDomEnv()
    await env.boot()

    const muteBtn = env.document.getElementById('sakana-mute-btn')
    const widget = env.getWidget()

    let prevented = false
    muteBtn.dispatchEvent({
      type: 'keydown',
      key: 'Enter',
      preventDefault() {
        prevented = true
      },
    })
    assert.equal(prevented, true)
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(widget._domAudio.muted, true)

    muteBtn.dispatchEvent({
      type: 'keydown',
      key: ' ',
      preventDefault() {},
    })
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'false')
    assert.equal(widget._domAudio.muted, false)

    // Simulate another browser tab toggling mute via storage event
    env.windowObj.dispatchEvent({
      type: 'storage',
      key: 'BangumiSakanaWidget_muted',
      newValue: 'true',
    })
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(widget._domAudio.muted, true)
  })
})
