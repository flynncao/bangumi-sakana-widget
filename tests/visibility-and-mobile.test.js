import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

const USERSCRIPT_SOURCE = readFileSync(new URL('../index.user.js', import.meta.url), 'utf8')

function createMockEnv({ initialStorage = {}, mobile = false } = {}) {
  const storageMap = new Map(Object.entries(initialStorage))
  const windowListeners = new Map()
  const mqListeners = []
  let isMobile = mobile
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
    set className(val) {
      this._className = String(val || '')
      this.classList.syncFromString(this._className)
    }

    get innerHTML() {
      return this._innerHTML
    }
    set innerHTML(html) {
      this._innerHTML = String(html)
      if (this.id === 'sakana-modal') {
        this.children = []
        const select = new MockElement('select')
        select.id = 'displayMode'
        const collapsedCheckbox = new MockElement('input')
        collapsedCheckbox.id = 'sakana-collapsed-checkbox'
        const saveBtn = new MockElement('a')
        saveBtn.id = 'sakana-setting-save-btn'
        const closeBtn = new MockElement('a')
        closeBtn.id = 'sakana-setting-close-btn'
        this.appendChild(select)
        this.appendChild(collapsedCheckbox)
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
    addEventListener(type, fn, capture = false) {
      if (!this.listeners.has(type)) this.listeners.set(type, [])
      if (capture) this.listeners.get(type).unshift(fn)
      else this.listeners.get(type).push(fn)
    }
    dispatchEvent(event) {
      let stopped = false
      const ev = {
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
      if (ev.type === 'click' && typeof this.onclick === 'function') {
        this.onclick(ev)
      }
    }
    click() {
      this.dispatchEvent({ type: 'click' })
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
      return sel === 'audio' ? this.getElementsByTagName('audio') : []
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
    createElement: (tag) => new MockElement(tag),
    getElementById: (id) => root._walk((el) => el.id === id)[0] || null,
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

  const chars = { takina: { audio: 'https://example.test/sakana.mp3' } }

  class MockSakanaWidget {
    constructor(opts = {}) {
      this._options = { character: 'takina', size: 200, ...opts }
      this._domAudio = document.createElement('audio')
      this._domCtrl = document.createElement('div')
      this._domCtrl.className = 'sakana-widget-ctrl'
      this._domCtrlClose = document.createElement('div')
      this._domCtrlClose.className = 'sakana-widget-ctrl-item'
      this._domCtrl.appendChild(this._domCtrlClose)
      this.sizeUpdates = [this._options.size]
      this.rawUnmountCalls = 0
      this._playAudio = () => this._domAudio.play()
      this._updateSize = (size) => {
        this._options.size = size
        this.sizeUpdates.push(size)
      }
      this._updateLimit = () => {}
      this.unmount = () => {
        this.rawUnmountCalls += 1
        return this
      }
      this.mount = (sel) => {
        const target = document.getElementById(sel.replace(/^#/, ''))
        target.appendChild(this._domAudio)
        target.appendChild(this._domCtrl)
        this._domCtrlClose.addEventListener('click', this.unmount)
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

  const loc = { href: 'https://bgm.tv/', reload() {} }
  const mediaQuery = {
    get matches() {
      return isMobile
    },
    addEventListener(type, fn) {
      if (type === 'change') mqListeners.push(fn)
    },
  }
  const windowObj = {
    location: loc,
    parent: { location: loc },
    matchMedia: () => mediaQuery,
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
    getWidget: () => lastWidget,
    setMobile(next) {
      isMobile = Boolean(next)
      for (const fn of mqListeners) fn({ matches: isMobile })
    },
    async boot() {
      vm.runInNewContext(USERSCRIPT_SOURCE, {
        window: windowObj,
        document,
        localStorage,
        SakanaWidget: MockSakanaWidget,
        alert: () => {},
        console,
      })
      await new Promise((r) => setImmediate(r))
      body.getElementsByTagName('script')[0].onload()
    },
  }
}

describe('persistent collapse (#5 綿飴) and mobile-friendly mode (#6 mizudiwood)', () => {
  it('persists collapsed state on close click across reloads and restores via Dock link', async () => {
    const first = createMockEnv({ mobile: false })
    await first.boot()

    const widgetEl = first.document.getElementById('sakana-widget')
    const dockBtn = first.document.getElementById('show-sakana-widget-btn')
    const collapseBtn = first.document.getElementById('sakana-collapse-btn')
    const widget = first.getWidget()

    assert.equal(widgetEl.style.display, 'block')
    assert.equal(dockBtn.style.display, 'none')
    assert.ok(collapseBtn, 'close button should be wired as #sakana-collapse-btn')

    // Click close button -> collapses and persists in localStorage
    collapseBtn.click()
    assert.equal(widgetEl.style.display, 'none')
    assert.equal(widgetEl.dataset.collapsed, 'true')
    assert.equal(dockBtn.style.display, '')
    assert.equal(first.localStorage.getItem('BangumiSakanaWidget_collapsed'), 'true')
    assert.equal(widget.rawUnmountCalls, 0, 'should collapse cleanly instead of unmounting')
    assert.equal(widget._domAudio.muted, true)

    // Simulated page reload -> stays collapsed instead of popping back up
    const second = createMockEnv({ initialStorage: first.localStorage.dump(), mobile: false })
    await second.boot()
    assert.equal(second.document.getElementById('sakana-widget').style.display, 'none')
    assert.equal(second.document.getElementById('sakana-mobile-launcher').style.display, 'none')
    assert.equal(second.document.getElementById('show-sakana-widget-btn').style.display, '')

    // Click Dock restore button -> expands again and clears collapsed flag
    second.document.getElementById('show-sakana-widget-btn').click()
    assert.equal(second.document.getElementById('sakana-widget').style.display, 'block')
    assert.equal(second.localStorage.getItem('BangumiSakanaWidget_collapsed'), 'false')
  })

  it('uses compact mobile launcher by default on narrow viewports and shrinks widget to 132px', async () => {
    const env = createMockEnv({ mobile: true })
    await env.boot()

    const widgetEl = env.document.getElementById('sakana-widget')
    const launcher = env.document.getElementById('sakana-mobile-launcher')
    const widget = env.getWidget()

    // On mobile with default displayMode='1', show compact launcher instead of blocking text
    assert.equal(widgetEl.style.display, 'none')
    assert.equal(launcher.style.display, 'flex')
    assert.equal(widget._options.size, 132)
    assert.equal(widgetEl.classList.contains('sakana-mobile-mode'), true)

    // Tap launcher -> expands compact mobile widget
    launcher.click()
    assert.equal(widgetEl.style.display, 'block')
    assert.equal(launcher.style.display, 'none')

    // Tap close button on mobile -> hides BOTH widget and launcher permanently
    env.document.getElementById('sakana-collapse-btn').click()
    assert.equal(widgetEl.style.display, 'none')
    assert.equal(launcher.style.display, 'none')
    assert.equal(env.localStorage.getItem('BangumiSakanaWidget_collapsed'), 'true')
  })

  it('resizes dynamically when switching between desktop and mobile viewports', async () => {
    const env = createMockEnv({ mobile: false })
    await env.boot()

    const widget = env.getWidget()
    assert.equal(widget._options.size, 200)

    env.setMobile(true)
    assert.equal(widget._options.size, 132)
    assert.equal(env.document.getElementById('sakana-widget').style.display, 'none')
    assert.equal(env.document.getElementById('sakana-mobile-launcher').style.display, 'flex')

    env.setMobile(false)
    assert.equal(widget._options.size, 200)
    assert.equal(env.document.getElementById('sakana-widget').style.display, 'block')
    assert.equal(env.document.getElementById('sakana-mobile-launcher').style.display, 'none')
  })
})
