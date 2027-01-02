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
      if (this.id === 'sakana-modal-backdrop') {
        this.children = []
        const modal = new MockElement('div')
        modal.id = 'sakana-modal'
        this.appendChild(modal)
        const closeIcon = new MockElement('button')
        closeIcon.id = 'sakana-modal-close-icon'
        modal.appendChild(closeIcon)
        for (const [group, values] of [
          ['displayMode', ['2', '1', '0']],
          ['voiceMode', ['standard', 'interrupt', 'overlap']],
          ['character', ['takina', 'chisato']],
        ]) {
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
        const saveBtn = new MockElement('button')
        saveBtn.id = 'sakana-setting-save-btn'
        const closeBtn = new MockElement('button')
        closeBtn.id = 'sakana-setting-close-btn'
        modal.appendChild(saveBtn)
        modal.appendChild(closeBtn)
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

    insertBefore(newNode, refNode) {
      if (newNode.parentNode) {
        newNode.parentNode.children = newNode.parentNode.children.filter((c) => c !== newNode)
      }
      const idx = this.children.indexOf(refNode)
      newNode.parentNode = this
      if (idx === -1) this.children.push(newNode)
      else this.children.splice(idx, 0, newNode)
      return newNode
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
      if (sel === 'audio') return this.getElementsByTagName('audio')
      if (sel === '.sakana-seg-btn') return this.getElementsByClassName('sakana-seg-btn')
      const m = sel.match(/^\[data-group="([^"]+)"\]$/)
      if (m) return this._walk((el) => el.dataset.group === m[1])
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

  const chars = {
    chisato: { audio: 'https://example.test/chinanago.mp3' },
    takina: { audio: 'https://example.test/sakana.mp3' },
  }

  class MockSakanaWidget {
    constructor(opts = {}) {
      this._options = { character: 'takina', size: 200, ...opts }
      this._char = this._options.character
      this._domAudio = document.createElement('audio')
      this._domCtrl = document.createElement('div')
      this._domCtrl.className = 'sakana-widget-ctrl'

      const person = document.createElement('div')
      person.className = 'sakana-widget-ctrl-item'
      person.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" class="sakana-widget-icon" viewBox="0 0 512 512"></svg>'
      this._domCtrlPerson = person

      const magic = document.createElement('div')
      magic.className = 'sakana-widget-ctrl-item'
      magic.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" class="sakana-widget-icon" viewBox="0 0 512 512"></svg>'
      this._domCtrlMagic = magic

      const github = document.createElement('a')
      github.className = 'sakana-widget-ctrl-item'
      github.href = '//github.com/dsrkafuu/sakana-widget'
      github.target = '_blank'
      github.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" class="sakana-widget-icon" viewBox="0 0 512 512"></svg>'

      const close = document.createElement('div')
      close.className = 'sakana-widget-ctrl-item'
      close.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" class="sakana-widget-icon" viewBox="0 0 512 512"></svg>'
      this._domCtrlClose = close

      this._domCtrl.appendChild(person)
      this._domCtrl.appendChild(magic)
      this._domCtrl.appendChild(github)
      this._domCtrl.appendChild(close)

      this.sizeUpdates = [this._options.size]
      this.rawUnmountCalls = 0
      this._playAudio = () => this._domAudio.play()
      this._updateSize = (size) => {
        this._options.size = size
        this.sizeUpdates.push(size)
      }
      this._updateLimit = () => {}
      this.setCharacter = (name) => {
        if (!chars[name]) throw new Error(`invalid character ${name}`)
        this._char = name
        this._domAudio.src = chars[name].audio
        this._domAudio.load()
        return this
      }
      this.nextCharacter = () => {
        const names = Object.keys(chars).sort()
        const idx = names.indexOf(this._char)
        return this.setCharacter(names[(idx + 1) % names.length])
      }
      this.unmount = () => {
        this.rawUnmountCalls += 1
        return this
      }
      this.mount = (sel) => {
        const target = document.getElementById(sel.replace(/^#/, ''))
        target.appendChild(this._domAudio)
        target.appendChild(this._domCtrl)
        this._domCtrlPerson.addEventListener('click', this.nextCharacter)
        this._domCtrlClose.addEventListener('click', this.unmount)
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
    static registerCharacter(name, def) {
      chars[name] = def
    }
  }

  const loc = {
    href: 'https://bgm.tv/',
    reloaded: false,
    reload() {
      this.reloaded = true
    },
  }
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
        setTimeout: () => 1,
        clearTimeout: () => {},
        console,
      })
      await new Promise((r) => setImmediate(r))
      body.getElementsByTagName('script')[0].onload()
    },
  }
}

describe('control bar consistency, always-available restore corner dot, GitHub link, and mobile mode', () => {
  it('aligns all 6 control bar icons on 512x512 Ionicons viewBox and overrides GitHub link to flynncao/bangumi-sakana-widget', async () => {
    const env = createMockEnv({ mobile: false })
    await env.boot()

    const ctrlBar = env.document.getElementsByClassName('sakana-widget-ctrl')[0]
    assert.equal(ctrlBar.children.length, 6)

    for (const item of ctrlBar.children) {
      assert.equal(item.classList.contains('sakana-widget-ctrl-item'), true)
      assert.match(item.innerHTML, /class="sakana-widget-icon"/)
      assert.match(item.innerHTML, /viewBox="0 0 512 512"/)
      assert.doesNotMatch(item.innerHTML, /width="256"|height="256"/)
    }

    // Close button stays at the far right end of the bar
    assert.equal(ctrlBar.children[5].id, 'sakana-collapse-btn')

    // GitHub icon link overridden to flynncao/bangumi-sakana-widget
    const ghLink = env.document.getElementById('sakana-github-link')
    assert.ok(ghLink)
    assert.equal(ghLink.href, 'https://github.com/flynncao/bangumi-sakana-widget')
    assert.equal(ghLink.target, '_blank')
    assert.equal(ghLink.rel, 'noopener noreferrer')
  })

  it('shows subtle corner dot on BOTH permanent hide (displayMode=0) and × collapse, and restores cleanly across reloads', async () => {
    // Case A: Permanent hide in settings modal (displayMode = '0')
    const permEnv = createMockEnv({ mobile: false })
    await permEnv.boot()
    permEnv.document.getElementById('sakana-setting-btn').click()
    const permBtn = permEnv.document
      .getElementById('sakana-modal-backdrop')
      .querySelectorAll('.sakana-seg-btn')
      .find((b) => b.dataset.group === 'displayMode' && b.dataset.value === '0')
    permBtn.click()
    permEnv.document.getElementById('sakana-setting-save-btn').click()

    const afterPermReload = createMockEnv({
      initialStorage: permEnv.localStorage.dump(),
      mobile: false,
    })
    await afterPermReload.boot()

    const dotA = afterPermReload.document.getElementById('sakana-restore-dot')
    const widgetA = afterPermReload.document.getElementById('sakana-widget')
    assert.equal(widgetA.style.display, 'none')
    assert.equal(dotA.style.display, 'block')
    assert.equal(dotA.dataset.hiddenReason, 'permanent')
    assert.equal(dotA.title, '恢复石蒜挂件')
    assert.equal(afterPermReload.document.getElementById('show-sakana-widget-btn'), null)

    // Click corner dot -> immediately restores and clears permanent hide in localStorage
    dotA.click()
    assert.equal(widgetA.style.display, 'block')
    assert.equal(dotA.style.display, 'none')
    assert.equal(afterPermReload.localStorage.getItem('BangumiSakanaWidget_displayMode'), '"1"')
    assert.equal(afterPermReload.localStorage.getItem('BangumiSakanaWidget_collapsed'), 'false')

    // Confirm persistence across a subsequent reload
    const afterRestoreReload = createMockEnv({
      initialStorage: afterPermReload.localStorage.dump(),
      mobile: false,
    })
    await afterRestoreReload.boot()
    assert.equal(afterRestoreReload.document.getElementById('sakana-widget').style.display, 'block')
    assert.equal(
      afterRestoreReload.document.getElementById('sakana-restore-dot').style.display,
      'none',
    )

    // Case B: Click × collapse -> persists collapsed and shows corner dot
    afterRestoreReload.document.getElementById('sakana-collapse-btn').click()
    assert.equal(afterRestoreReload.document.getElementById('sakana-widget').style.display, 'none')
    assert.equal(
      afterRestoreReload.document.getElementById('sakana-restore-dot').style.display,
      'block',
    )
    assert.equal(afterRestoreReload.localStorage.getItem('BangumiSakanaWidget_collapsed'), 'true')

    const afterCollapseReload = createMockEnv({
      initialStorage: afterRestoreReload.localStorage.dump(),
      mobile: false,
    })
    await afterCollapseReload.boot()
    assert.equal(afterCollapseReload.document.getElementById('sakana-widget').style.display, 'none')
    assert.equal(
      afterCollapseReload.document.getElementById('sakana-restore-dot').style.display,
      'block',
    )

    // Click corner dot to restore from × collapse
    afterCollapseReload.document.getElementById('sakana-restore-dot').click()
    assert.equal(
      afterCollapseReload.document.getElementById('sakana-widget').style.display,
      'block',
    )
    assert.equal(afterCollapseReload.localStorage.getItem('BangumiSakanaWidget_collapsed'), 'false')
  })

  it('uses corner dot on mobile default and shrinks expanded widget to 132px, resizing dynamically', async () => {
    const env = createMockEnv({ mobile: true })
    await env.boot()

    const widgetEl = env.document.getElementById('sakana-widget')
    const dot = env.document.getElementById('sakana-restore-dot')
    const widget = env.getWidget()

    assert.equal(widgetEl.style.display, 'none')
    assert.equal(dot.style.display, 'block')
    assert.equal(dot.dataset.hiddenReason, 'mobile')
    assert.equal(widget._options.size, 132)
    assert.equal(widgetEl.classList.contains('sakana-mobile-mode'), true)

    // Tap corner dot -> expands compact 132px mobile widget
    dot.click()
    assert.equal(widgetEl.style.display, 'block')
    assert.equal(dot.style.display, 'none')

    // Switch back to desktop -> resizes to 200px
    env.setMobile(false)
    assert.equal(widget._options.size, 200)
    assert.equal(widgetEl.style.display, 'block')
    assert.equal(dot.style.display, 'none')

    // Switch back to mobile -> collapses to corner dot and 132px
    env.setMobile(true)
    assert.equal(widget._options.size, 132)
    assert.equal(widgetEl.style.display, 'none')
    assert.equal(dot.style.display, 'block')
  })

  it('does not register duplicate takina-default, toggles takina <-> chisato in 1 click, and persists character across reloads', async () => {
    const first = createMockEnv({ mobile: false })
    await first.boot()

    const widget1 = first.getWidget()
    assert.deepEqual(Object.keys(widget1.constructor.getCharacters()).sort(), ['chisato', 'takina'])
    assert.equal(widget1._char, 'takina')

    // 1 click on character switch button toggles directly to chisato
    widget1._domCtrlPerson.click()
    assert.equal(widget1._char, 'chisato')
    assert.equal(first.localStorage.getItem('BangumiSakanaWidget_character'), '"chisato"')

    // Simulated reload restores chisato
    const second = createMockEnv({ initialStorage: first.localStorage.dump(), mobile: false })
    await second.boot()
    const widget2 = second.getWidget()
    assert.equal(widget2._char, 'chisato')

    // Next click toggles right back to takina
    widget2._domCtrlPerson.click()
    assert.equal(widget2._char, 'takina')
    assert.equal(second.localStorage.getItem('BangumiSakanaWidget_character'), '"takina"')

    // Cross-tab storage sync switches character without looping
    second.windowObj.dispatchEvent({
      type: 'storage',
      key: 'BangumiSakanaWidget_character',
      newValue: '"chisato"',
    })
    assert.equal(widget2._char, 'chisato')
  })
})
