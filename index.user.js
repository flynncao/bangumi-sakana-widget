// ==UserScript==
// @name  Bangumi Sakana Widget
// @version 0.0.5
// @description Introduce Sakana-Widget to Bangumi!
// @author Flynn Cao
// @updateURL  https://github.com/flynncao/bangumi-sakana-widget/raw/main/index.user.js
// @downloadURL https://github.com/flynncao/bangumi-sakana-widget/raw/main/index.user.js
// @namespace https://flynncao.uk/
// @match  https://bangumi.tv/*
// @match  https://chii.in/*
// @match  https://bgm.tv/*
// @include /^https?:\/\/(((fast\.)?bgm\.tv)|chii\.in|bangumi\.tv)*/
// @license MIT
// ==/UserScript==

;(async function () {
  const mediaQueryResult = window.matchMedia('(max-width: 700px)')
  if (window.location !== window.parent.location) {
    // if the script is running in an iframe, cancel the execution
    return
  }

  const NAMESPACE = 'BangumiSakanaWidget'
  const REPO_URL = 'https://github.com/flynncao/bangumi-sakana-widget'
  const STORAGE_KEYS = {
    muted: `${NAMESPACE}_muted`,
    displayMode: `${NAMESPACE}_displayMode`,
    collapsed: `${NAMESPACE}_collapsed`,
    character: `${NAMESPACE}_character`,
  }

  const DEFAULT_SETTINGS = {
    muted: false,
    displayMode: '1', // '0' for permanent hide, '1' for compact corner dot on mobile, '2' for always show
    collapsed: false, // persisted collapse state when user closes the widget
    character: 'takina', // last selected character ('takina' | 'chisato')
  }

  // Ionicons 5 (512x512, stroke-width 32) to match native sakana-widget-z@1.0.3 icons identically
  const ICONS = {
    unmuted:
      '<svg xmlns="http://www.w3.org/2000/svg" class="sakana-widget-icon" aria-hidden="true" focusable="false" viewBox="0 0 512 512"><path d="M126 192H56a8 8 0 0 0-8 8v112a8 8 0 0 0 8 8h70a8 8 0 0 1 5.14 1.86L232 408a8 8 0 0 0 13-6.2V110.2a8 8 0 0 0-13-6.2l-100.86 86.14A8 8 0 0 1 126 192z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/><path d="M320 320c9.74-19.38 16-40.84 16-64 0-23.48-6-44.42-16-64M368 368c19.48-33.92 32-64.06 32-112s-12-77.74-32-112M416 416c30-46 48-91.43 48-160s-18-113-48-160" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/></svg>',
    muted:
      '<svg xmlns="http://www.w3.org/2000/svg" class="sakana-widget-icon" aria-hidden="true" focusable="false" viewBox="0 0 512 512"><path d="M416 432 64 80" fill="none" stroke="currentColor" stroke-linecap="round" stroke-miterlimit="10" stroke-width="32"/><path d="M240 164.61V110.2a8 8 0 0 0-13-6.2l-43.52 37.16M126 192H56a8 8 0 0 0-8 8v112a8 8 0 0 0 8 8h70a8 8 0 0 1 5.14 1.86L232 408a8 8 0 0 0 13-6.2v-73.32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/><path d="M320 320c9.74-19.38 16-40.84 16-64 0-23.48-6-44.42-16-64M368 368c19.48-33.92 32-64.06 32-112s-12-77.74-32-112" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/></svg>',
    settings:
      '<svg xmlns="http://www.w3.org/2000/svg" class="sakana-widget-icon" aria-hidden="true" focusable="false" viewBox="0 0 512 512"><path d="M262.29 192.31a64 64 0 1 0 57.4 57.4 64.13 64.13 0 0 0-57.4-57.4zM416.39 256a154.34 154.34 0 0 1-1.53 20.79l45.21 35.46a10.81 10.81 0 0 1 2.45 13.75l-42.77 74a10.81 10.81 0 0 1-13.14 4.59l-44.9-18.08a16.11 16.11 0 0 0-15.17 1.75A164.48 164.48 0 0 1 325 400.8a15.94 15.94 0 0 0-8.82 12.14l-6.73 47.89a11.08 11.08 0 0 1-10.68 9.17h-85.54a11.11 11.11 0 0 1-10.69-8.87l-6.72-47.82a16.07 16.07 0 0 0-9-12.22 155.3 155.3 0 0 1-21.46-12.57 16 16 0 0 0-15.11-1.71l-44.89 18.07a10.81 10.81 0 0 1-13.14-4.58l-42.77-74a10.8 10.8 0 0 1 2.45-13.75l38.21-30a16.05 16.05 0 0 0 6-14.08c-.36-4.17-.58-8.33-.58-12.5s.21-8.27.58-12.35a16 16 0 0 0-6.07-13.94l-38.19-30A10.81 10.81 0 0 1 49.48 186l42.77-74a10.81 10.81 0 0 1 13.14-4.59l44.9 18.08a16.11 16.11 0 0 0 15.17-1.75A164.48 164.48 0 0 1 187 111.2a15.94 15.94 0 0 0 8.82-12.14l6.73-47.89A11.08 11.08 0 0 1 213.23 42h85.54a11.11 11.11 0 0 1 10.69 8.87l6.72 47.82a16.07 16.07 0 0 0 9 12.22 155.3 155.3 0 0 1 21.46 12.57 16 16 0 0 0 15.11 1.71l44.89-18.07a10.81 10.81 0 0 1 13.14 4.58l42.77 74a10.8 10.8 0 0 1-2.45 13.75l-38.21 30a16.05 16.05 0 0 0-6 14.08c.36 4.17.58 8.33.58 12.5z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/></svg>',
  }

  const MOBILE_WIDGET_SIZE = 132
  const DESKTOP_WIDGET_SIZE = 200

  function setLocalStorageKey(key, value) {
    try {
      localStorage.setItem(`${NAMESPACE}_${key}`, JSON.stringify(value))
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }

  function getLocalStorageKey(key) {
    try {
      const value = localStorage.getItem(`${NAMESPACE}_${key}`)
      return value !== null ? JSON.parse(value) : undefined
    } catch {
      return undefined
    }
  }

  async function initStorage() {
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      const value = getLocalStorageKey(key)
      if (value === undefined) {
        setLocalStorageKey(key, DEFAULT_SETTINGS[key])
      }
    }
  }

  async function setStorageKey(key, value) {
    setLocalStorageKey(key, value)
  }

  async function getStorageKey(key) {
    return getLocalStorageKey(key)
  }

  await initStorage()

  const userSettings = {
    muted: Boolean(await getStorageKey('muted')),
    displayMode: String(await getStorageKey('displayMode')),
    collapsed: Boolean(await getStorageKey('collapsed')),
    character: String((await getStorageKey('character')) || DEFAULT_SETTINGS.character),
  }

  let mobileExpanded = false
  let widgetInstance = null

  function isMobileViewport() {
    return Boolean(mediaQueryResult && mediaQueryResult.matches)
  }

  function isWidgetHidden() {
    const mobile = isMobileViewport()
    return (
      userSettings.displayMode === '0' ||
      userSettings.collapsed ||
      (mobile && userSettings.displayMode === '1' && !mobileExpanded)
    )
  }

  function computeVisibility() {
    const mobile = isMobileViewport()
    const hidden = isWidgetHidden()
    return {
      widgetVisible: !hidden,
      restoreDotVisible: hidden,
      dockRestoreVisible: hidden,
      mobileMode: mobile,
    }
  }

  function collectWidgetAudioElements() {
    const audioSet = new Set()
    if (widgetInstance && widgetInstance._domAudio) {
      audioSet.add(widgetInstance._domAudio)
    }
    const widgetRoot = document.getElementById('sakana-widget')
    if (widgetRoot && typeof widgetRoot.querySelectorAll === 'function') {
      for (const audio of widgetRoot.querySelectorAll('audio')) {
        audioSet.add(audio)
      }
    }
    return Array.from(audioSet)
  }

  function attachAudioGuard(audio) {
    if (!audio || audio.__sakanaMuteGuardAttached) return
    if (typeof audio.addEventListener === 'function') {
      audio.addEventListener('play', () => {
        if (userSettings.muted || isWidgetHidden()) {
          audio.muted = true
          audio.volume = 0
          if (typeof audio.pause === 'function') {
            audio.pause()
          }
        }
      })
    }
    audio.__sakanaMuteGuardAttached = true
  }

  function applyMuteState(muted) {
    const isMuted = Boolean(muted) || isWidgetHidden()
    for (const audio of collectWidgetAudioElements()) {
      attachAudioGuard(audio)
      audio.muted = isMuted
      audio.volume = isMuted ? 0 : 1
      if (isMuted) {
        if (typeof audio.pause === 'function') {
          audio.pause()
        }
        try {
          audio.currentTime = 0
        } catch {
          // Ignore if audio metadata is not loaded yet
        }
      }
    }
  }

  function patchWidgetControls(instance, ctrlBar) {
    if (!instance || instance.__sakanaPatched) return

    if (typeof instance._playAudio === 'function') {
      const originalPlayAudio = instance._playAudio.bind(instance)
      instance._playAudio = function () {
        if (userSettings.muted || isWidgetHidden()) {
          applyMuteState(true)
          return
        }
        applyMuteState(false)
        return originalPlayAudio()
      }
    }

    if (typeof instance.setCharacter === 'function') {
      const originalSetCharacter = instance.setCharacter.bind(instance)
      instance.setCharacter = function (nextChar, ...rest) {
        const result = originalSetCharacter(nextChar, ...rest)
        if (typeof nextChar === 'string' && nextChar) {
          userSettings.character = nextChar
          if (!instance.__sakanaSuppressCharacterPersist) {
            setStorageKey('character', nextChar)
          }
        }
        applyMuteState(userSettings.muted)
        return result
      }
    }

    if (instance._domCtrlPerson) {
      instance._domCtrlPerson.title = '切换角色'
      instance._domCtrlPerson.setAttribute('aria-label', '切换角色')
    }

    if (instance._domCtrlMagic) {
      instance._domCtrlMagic.title = '自动模式'
      instance._domCtrlMagic.setAttribute('aria-label', '自动模式')
    }

    // Override upstream GitHub icon link to point directly to this repository
    if (ctrlBar && typeof ctrlBar.getElementsByTagName === 'function') {
      const githubLink = ctrlBar.getElementsByTagName('a')[0]
      if (githubLink) {
        githubLink.id = 'sakana-github-link'
        githubLink.href = REPO_URL
        githubLink.target = '_blank'
        githubLink.rel = 'noopener noreferrer'
        githubLink.title = 'GitHub 仓库 (flynncao/bangumi-sakana-widget)'
        githubLink.setAttribute('aria-label', '访问 GitHub 仓库')
      }
    }

    // Intercept built-in close button (×) so collapsing persists across reloads
    // instead of permanently unmounting only for the current page view.
    if (typeof instance.unmount === 'function') {
      instance._originalUnmount = instance.unmount.bind(instance)
      instance.unmount = function () {
        setCollapsed(true)
        return instance
      }
    }

    const closeCtrl = instance._domCtrlClose
    if (closeCtrl) {
      closeCtrl.id = 'sakana-collapse-btn'
      closeCtrl.setAttribute('role', 'button')
      closeCtrl.tabIndex = 0
      closeCtrl.title = '收起小组件（刷新不重弹，点左下角小圆点可恢复）'
      closeCtrl.setAttribute('aria-label', '收起小组件')
      if (typeof closeCtrl.addEventListener === 'function') {
        closeCtrl.addEventListener(
          'click',
          (event) => {
            if (event && typeof event.stopImmediatePropagation === 'function') {
              event.stopImmediatePropagation()
            }
            if (event && typeof event.preventDefault === 'function') {
              event.preventDefault()
            }
            setCollapsed(true)
          },
          true,
        )
        closeCtrl.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            setCollapsed(true)
          }
        })
      }
    }

    instance.__sakanaPatched = true
  }

  // Initialize the widgets
  const el = document.createElement('div')
  const script = document.createElement('script')
  const css = document.createElement('link')
  const style = document.createElement('style')
  const modal = document.createElement('div')

  // Subtle always-available corner dot to restore the widget when hidden or collapsed
  // Works natively in Bangumi 超合金组件 and Tampermonkey without GM menu APIs.
  const restoreDot = document.createElement('button')
  restoreDot.id = 'sakana-restore-dot'
  restoreDot.type = 'button'
  restoreDot.setAttribute('aria-label', '点击显示石蒜挂件')
  restoreDot.setAttribute('data-tooltip', '点击显示石蒜挂件')
  restoreDot.title = '点击显示石蒜挂件'

  const settingBtn = document.createElement('div')
  settingBtn.id = 'sakana-setting-btn'
  settingBtn.className = 'sakana-widget-ctrl-item'
  settingBtn.setAttribute('role', 'button')
  settingBtn.tabIndex = 0
  settingBtn.title = '设置'
  settingBtn.setAttribute('aria-label', '设置')
  settingBtn.innerHTML = ICONS.settings
  const openSettingsModal = function () {
    const modalEl = document.getElementById('sakana-modal')
    if (modalEl && modalEl.style.display === 'none') {
      const displaySelect = document.getElementById('displayMode')
      if (displaySelect) displaySelect.value = userSettings.displayMode
      const collapsedCheckbox = document.getElementById('sakana-collapsed-checkbox')
      if (collapsedCheckbox) collapsedCheckbox.checked = userSettings.collapsed
      modalEl.style.display = 'block'
    }
  }
  settingBtn.onclick = openSettingsModal
  settingBtn.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openSettingsModal()
    }
  })

  const muteBtn = document.createElement('div')
  muteBtn.id = 'sakana-mute-btn'
  muteBtn.className = 'sakana-widget-ctrl-item'
  muteBtn.setAttribute('role', 'button')
  muteBtn.tabIndex = 0

  function updateMuteButtonUI(muted) {
    const isMuted = Boolean(muted)
    muteBtn.innerHTML = isMuted ? ICONS.muted : ICONS.unmuted
    muteBtn.setAttribute('aria-pressed', String(isMuted))
    muteBtn.setAttribute('aria-label', isMuted ? '取消静音' : '静音')
    muteBtn.title = isMuted ? '已静音（点击取消静音）' : '声音开启（点击静音）'
    muteBtn.dataset.muted = String(isMuted)
    muteBtn.classList.toggle('is-muted', isMuted)
  }

  function setMuted(nextMuted, { persist = true } = {}) {
    const isMuted = Boolean(nextMuted)
    userSettings.muted = isMuted
    if (persist) {
      setStorageKey('muted', isMuted)
    }
    updateMuteButtonUI(isMuted)
    applyMuteState(isMuted)
  }

  function toggleMute() {
    setMuted(!userSettings.muted)
  }

  const showSakanaWidgetBtn = document.createElement('li')
  showSakanaWidgetBtn.id = 'show-sakana-widget-btn'
  showSakanaWidgetBtn.className = 'last'
  showSakanaWidgetBtn.innerHTML = '<a href="javascript:void(0)">显示石蒜</a>'

  function applyVisibilityState() {
    const vis = computeVisibility()
    const widgetEl = document.getElementById('sakana-widget') || el
    widgetEl.style.display = vis.widgetVisible ? 'block' : 'none'
    widgetEl.dataset.collapsed = String(Boolean(userSettings.collapsed))
    widgetEl.dataset.mobile = String(Boolean(vis.mobileMode))
    widgetEl.classList.toggle('sakana-mobile-mode', Boolean(vis.mobileMode))

    restoreDot.style.display = vis.restoreDotVisible ? 'block' : 'none'
    restoreDot.setAttribute('aria-expanded', String(Boolean(vis.widgetVisible)))
    restoreDot.dataset.hiddenReason =
      userSettings.displayMode === '0'
        ? 'permanent'
        : userSettings.collapsed
          ? 'collapsed'
          : vis.mobileMode
            ? 'mobile'
            : 'visible'
    showSakanaWidgetBtn.style.display = vis.dockRestoreVisible ? '' : 'none'

    if (widgetInstance && typeof widgetInstance._updateSize === 'function') {
      const targetSize = vis.mobileMode ? MOBILE_WIDGET_SIZE : DESKTOP_WIDGET_SIZE
      if (widgetInstance._options && widgetInstance._options.size !== targetSize) {
        widgetInstance._updateSize(targetSize)
        if (typeof widgetInstance._updateLimit === 'function') {
          widgetInstance._updateLimit(targetSize)
        }
      }
    }

    if (!vis.widgetVisible) {
      applyMuteState(true)
    } else {
      applyMuteState(userSettings.muted)
    }
  }

  function setCollapsed(nextCollapsed, { persist = true } = {}) {
    const isCollapsed = Boolean(nextCollapsed)
    userSettings.collapsed = isCollapsed
    if (isCollapsed) {
      mobileExpanded = false
    }
    if (persist) {
      setStorageKey('collapsed', isCollapsed)
    }
    applyVisibilityState()
  }

  function restoreWidget() {
    if (userSettings.displayMode === '0') {
      const nextMode = isMobileViewport() ? '2' : '1'
      userSettings.displayMode = nextMode
      setStorageKey('displayMode', nextMode)
    }
    if (isMobileViewport()) {
      mobileExpanded = true
    }
    setCollapsed(false)
  }

  showSakanaWidgetBtn.onclick = restoreWidget
  restoreDot.onclick = restoreWidget
  restoreDot.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      restoreWidget()
    }
  })

  updateMuteButtonUI(userSettings.muted)
  muteBtn.onclick = toggleMute
  muteBtn.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleMute()
    }
  })

  if (mediaQueryResult && typeof mediaQueryResult.addEventListener === 'function') {
    mediaQueryResult.addEventListener('change', () => {
      if (!isMobileViewport()) {
        mobileExpanded = false
      }
      applyVisibilityState()
    })
  }

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.muted) {
      try {
        const nextMuted = event.newValue !== null ? Boolean(JSON.parse(event.newValue)) : false
        setMuted(nextMuted, { persist: false })
      } catch {
        // Ignore malformed external storage payloads
      }
    } else if (event.key === STORAGE_KEYS.collapsed) {
      try {
        const nextCollapsed = event.newValue !== null ? Boolean(JSON.parse(event.newValue)) : false
        setCollapsed(nextCollapsed, { persist: false })
      } catch {
        // Ignore malformed external storage payloads
      }
    } else if (event.key === STORAGE_KEYS.displayMode) {
      try {
        const nextMode = event.newValue !== null ? String(JSON.parse(event.newValue)) : '1'
        userSettings.displayMode = nextMode
        applyVisibilityState()
      } catch {
        // Ignore malformed external storage payloads
      }
    } else if (event.key === STORAGE_KEYS.character) {
      try {
        const nextChar =
          event.newValue !== null ? String(JSON.parse(event.newValue)) : DEFAULT_SETTINGS.character
        if (
          widgetInstance &&
          typeof widgetInstance.setCharacter === 'function' &&
          typeof SakanaWidget !== 'undefined' &&
          SakanaWidget.getCharacter(nextChar)
        ) {
          widgetInstance.__sakanaSuppressCharacterPersist = true
          try {
            widgetInstance.setCharacter(nextChar)
          } finally {
            widgetInstance.__sakanaSuppressCharacterPersist = false
          }
        }
      } catch {
        // Ignore malformed external storage payloads
      }
    }
  })

  modal.id = 'sakana-modal'
  modal.style.display = 'none'
  modal.innerHTML = `
    <div class="sakana-modal-content">
      <h1>设置</h1>
      <br>
      <div class="sakana-modal-item">
        <label for="displayMode">小组件显示模式:</label>
        <select id="displayMode">
          <option value="0">永久隐藏（保留左下角小圆点）</option>
          <option value="1">移动端收起为小圆点（推荐）</option>
          <option value="2">始终展开</option>
        </select>
      </div>
      <div class="sakana-modal-item">
        <label for="sakana-collapsed-checkbox">
          <input id="sakana-collapsed-checkbox" type="checkbox" />
          彻底收起（刷新页面不再弹出）
        </label>
      </div>
      <br>
      <p class="sakana-modal-item"><a id="sakana-setting-save-btn" class="button">保存</a><a id="sakana-setting-close-btn" class="button">关闭</a></p>
    </div>
  `

  style.id = 'bangumi-sakana-widget-style'
  style.textContent = `
    #sakana-widget {
      position: fixed;
      bottom: 22px;
      left: 50px;
      z-index: 91;
    }
    #sakana-widget .sakana-widget-ctrl {
      width: auto;
      height: 24px;
      padding: 0 2px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
    }
    #sakana-widget .sakana-widget-ctrl-item {
      width: 28px;
      height: 24px;
      padding: 0;
      margin: 0;
      border: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      line-height: 0;
      color: #555;
      text-decoration: none;
      box-sizing: border-box;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    #sakana-widget .sakana-widget-ctrl-item:hover {
      color: #333;
      background-color: rgba(255, 255, 255, 0.35);
      border-radius: 4px;
    }
    #sakana-widget .sakana-widget-icon {
      display: block;
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      vertical-align: middle;
    }
    #sakana-mute-btn.is-muted {
      color: #d94848;
    }
    #sakana-restore-dot {
      position: fixed;
      left: 16px;
      bottom: calc(16px + env(safe-area-inset-bottom, 0px));
      z-index: 91;
      width: 14px;
      height: 14px;
      padding: 0;
      margin: 0;
      border-radius: 999px;
      border: 1.5px solid rgba(255, 255, 255, 0.9);
      background: rgba(240, 145, 153, 0.65);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
      opacity: 0.72;
      cursor: pointer;
      display: none;
      touch-action: manipulation;
      transition: transform 0.18s ease, opacity 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease;
    }
    #sakana-restore-dot::after {
      content: '';
      position: absolute;
      inset: -10px;
    }
    #sakana-restore-dot::before {
      content: attr(data-tooltip);
      position: absolute;
      left: 22px;
      top: 50%;
      transform: translateY(-50%) translateX(-4px);
      white-space: nowrap;
      padding: 4px 8px;
      border-radius: 4px;
      background: rgba(24, 24, 27, 0.88);
      color: #fff;
      font-size: 12px;
      line-height: 1.2;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.16s ease, transform 0.16s ease;
    }
    #sakana-restore-dot:hover,
    #sakana-restore-dot:focus-visible {
      opacity: 1;
      background: rgba(240, 145, 153, 0.98);
      transform: scale(1.25);
      box-shadow: 0 3px 10px rgba(240, 145, 153, 0.45);
      outline: none;
    }
    #sakana-restore-dot:hover::before,
    #sakana-restore-dot:focus-visible::before {
      opacity: 1;
      transform: translateY(-50%) translateX(0);
    }
    #sakana-modal {
      display: none;
      position: fixed;
      z-index: 100;
      left: 50vw;
      top: 50vh;
      transform: translate(-50%, -50%);
      width: min(92vw, 360px);
      min-height: 189px;
      max-height: 85vh;
      overflow-y: auto;
      background-color: rgba(0, 0, 0, 0.85);
      color: #eee;
      border-radius: 6px;
    }
    .sakana-modal-content {
      background-color: transparent;
      margin: 5% auto;
      padding: 20px;
      width: 88%;
    }
    .sakana-modal-item {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 10px 0;
      flex-wrap: wrap;
    }
    .sakana-modal-item .button {
      font-size: 1.15rem;
      margin-right: 10px;
      cursor: pointer;
    }
    @media (max-width: 700px) {
      #sakana-widget,
      #sakana-widget.sakana-mobile-mode {
        left: 10px;
        bottom: calc(12px + env(safe-area-inset-bottom, 0px));
      }
      #sakana-widget .sakana-widget-ctrl {
        height: 34px;
        padding: 0 4px;
      }
      #sakana-widget .sakana-widget-ctrl-item {
        width: 34px;
        height: 34px;
        touch-action: manipulation;
      }
      #sakana-widget .sakana-widget-icon {
        width: 19px;
        height: 19px;
      }
      #sakana-restore-dot {
        left: 12px;
        bottom: calc(14px + env(safe-area-inset-bottom, 0px));
        width: 16px;
        height: 16px;
      }
    }
  `

  // Main Container (hidden before mount when collapsed or permanent hidden)
  el.id = 'sakana-widget'
  applyVisibilityState()
  document.body.appendChild(el)
  document.body.appendChild(restoreDot)

  css.rel = 'stylesheet'
  css.href = 'https://cdn.jsdelivr.net/npm/sakana-widget-z@1.0.3/lib/sakana.min.css'
  script.type = 'text/javascript'
  script.src = 'https://cdn.jsdelivr.net/npm/sakana-widget-z@1.0.3/lib/sakana.min.js'
  script.async = true

  // Load the widget
  script.onload = function () {
    const initialCharacter = SakanaWidget.getCharacter(userSettings.character)
      ? userSettings.character
      : DEFAULT_SETTINGS.character
    userSettings.character = initialCharacter
    const initialSize = isMobileViewport() ? MOBILE_WIDGET_SIZE : DESKTOP_WIDGET_SIZE
    widgetInstance = new SakanaWidget({
      character: initialCharacter,
      size: initialSize,
    }).mount('#sakana-widget')
    const ctrlBar = document.getElementsByClassName('sakana-widget-ctrl')[0]
    patchWidgetControls(widgetInstance, ctrlBar)
    if (ctrlBar) {
      const closeCtrl = widgetInstance._domCtrlClose
      if (
        closeCtrl &&
        closeCtrl.parentNode === ctrlBar &&
        typeof ctrlBar.insertBefore === 'function'
      ) {
        ctrlBar.insertBefore(muteBtn, closeCtrl)
        ctrlBar.insertBefore(settingBtn, closeCtrl)
      } else {
        ctrlBar.appendChild(muteBtn)
        ctrlBar.appendChild(settingBtn)
      }
    }
    updateMuteButtonUI(userSettings.muted)
    applyVisibilityState()
  }

  // Append the elements
  document.head.appendChild(style)
  document.head.appendChild(css)
  document.body.appendChild(script)
  document.body.appendChild(modal)

  const saveBtn = document.getElementById('sakana-setting-save-btn')
  if (saveBtn) {
    saveBtn.onclick = function () {
      const displaySelect = document.getElementById('displayMode')
      if (displaySelect) {
        userSettings.displayMode = String(displaySelect.value)
        setStorageKey('displayMode', userSettings.displayMode)
      }
      const collapsedCheckbox = document.getElementById('sakana-collapsed-checkbox')
      if (collapsedCheckbox) {
        userSettings.collapsed = Boolean(collapsedCheckbox.checked)
        setStorageKey('collapsed', userSettings.collapsed)
      }
      alert('设置已保存')
      const modalEl = document.getElementById('sakana-modal')
      if (modalEl) {
        modalEl.style.display = 'none'
      }
      window.location.reload()
    }
  }

  const closeBtn = document.getElementById('sakana-setting-close-btn')
  if (closeBtn) {
    closeBtn.onclick = function () {
      const modalEl = document.getElementById('sakana-modal')
      if (modalEl) {
        modalEl.style.display = 'none'
      }
    }
  }

  const displaySelect = document.getElementById('displayMode')
  if (displaySelect) {
    displaySelect.value = userSettings.displayMode
  }

  const dock = document.getElementById('dock')
  const dockList = dock && dock.getElementsByTagName('ul')[0]
  if (dockList) {
    dockList.appendChild(showSakanaWidgetBtn)
  }
})()
