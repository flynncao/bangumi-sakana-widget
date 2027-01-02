// ==UserScript==
// @name  Bangumi Sakana Widget
// @version 0.0.4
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
  const STORAGE_KEYS = {
    muted: `${NAMESPACE}_muted`,
    displayMode: `${NAMESPACE}_displayMode`,
    collapsed: `${NAMESPACE}_collapsed`,
  }

  const DEFAULT_SETTINGS = {
    muted: false,
    displayMode: '1', // '0' for always hide, '1' for compact launcher on mobile, '2' for always show
    collapsed: false, // persisted collapse state when user closes the widget
  }

  const MUTE_ICONS = {
    unmuted:
      '<svg class="sakana-widget-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>',
    muted:
      '<svg class="sakana-widget-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>',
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
  }

  let mobileExpanded = false
  let widgetInstance = null

  function isMobileViewport() {
    return Boolean(mediaQueryResult && mediaQueryResult.matches)
  }

  function computeVisibility() {
    const mobile = isMobileViewport()
    if (userSettings.displayMode === '0' || userSettings.collapsed) {
      return {
        widgetVisible: false,
        mobileLauncherVisible: false,
        dockRestoreVisible: true,
        mobileMode: mobile,
      }
    }
    if (mobile && userSettings.displayMode === '1' && !mobileExpanded) {
      return {
        widgetVisible: false,
        mobileLauncherVisible: true,
        dockRestoreVisible: false,
        mobileMode: true,
      }
    }
    return {
      widgetVisible: true,
      mobileLauncherVisible: false,
      dockRestoreVisible: false,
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
        if (userSettings.muted || userSettings.collapsed) {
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
    const isMuted = Boolean(muted) || Boolean(userSettings.collapsed)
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

  function patchWidgetAudioAndClose(instance) {
    if (!instance || instance.__sakanaPatched) return

    if (typeof instance._playAudio === 'function') {
      const originalPlayAudio = instance._playAudio.bind(instance)
      instance._playAudio = function () {
        if (userSettings.muted || userSettings.collapsed) {
          applyMuteState(true)
          return
        }
        applyMuteState(false)
        return originalPlayAudio()
      }
    }

    if (typeof instance.setCharacter === 'function') {
      const originalSetCharacter = instance.setCharacter.bind(instance)
      instance.setCharacter = function (...args) {
        const result = originalSetCharacter(...args)
        applyMuteState(userSettings.muted)
        return result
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
      closeCtrl.title = '收起小组件（刷新不重弹，可从顶部导航恢复）'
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

  const mobileLauncher = document.createElement('button')
  mobileLauncher.id = 'sakana-mobile-launcher'
  mobileLauncher.type = 'button'
  mobileLauncher.setAttribute('aria-label', '展开石蒜小组件')
  mobileLauncher.title = '点击展开石蒜小组件'
  mobileLauncher.textContent = '🐟'

  const settingBtn = document.createElement('div')
  settingBtn.id = 'sakana-setting-btn'
  settingBtn.className = 'sakana-widget-ctrl-item'
  settingBtn.setAttribute('role', 'button')
  settingBtn.tabIndex = 0
  settingBtn.title = '设置'
  settingBtn.setAttribute('aria-label', '设置')
  settingBtn.innerHTML = `<svg t="1739528129330" class="sakana-widget-icon" aria-hidden="true" focusable="false" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="2038" data-darkreader-inline-fill="" width="256" height="256"><path fill="currentColor" d="M 501.76 385.024 c -70.0416 0 -126.976 56.9344 -126.976 126.976 s 56.9344 126.976 126.976 126.976 s 126.976 -56.9344 126.976 -126.976 s -56.9344 -126.976 -126.976 -126.976 Z m 0 204.8 c -43.008 0 -77.824 -34.816 -77.824 -77.824 s 34.816 -77.824 77.824 -77.824 s 77.824 34.816 77.824 77.824 s -34.816 77.824 -77.824 77.824 Z M 279.962 556.032 a 20.48 20.48 0 0 0 18.2272 -22.528 c -0.8192 -7.168 -1.2288 -14.336 -1.2288 -21.504 c 0 -11.264 -9.216 -20.48 -20.48 -20.48 s -20.48 9.216 -20.48 20.48 c 0 8.8064 0.4096 17.408 1.4336 25.8048 c 1.024 10.4448 10.0352 18.432 20.2752 18.432 c 0.6144 0 1.4336 -0.2048 2.2528 -0.2048 Z M 501.76 716.8 c -66.3552 0 -129.024 -32.5632 -167.526 -87.2448 c -9.6256 -13.7216 -17.6128 -28.4672 -23.552 -43.8272 a 20.3366 20.3366 0 0 0 -26.4192 -11.6736 c -10.4448 4.096 -15.7696 15.9744 -11.6736 26.4192 c 7.168 18.6368 16.7936 36.2496 28.2624 52.6336 c 46.2848 65.536 121.242 104.653 200.909 104.653 c 11.264 0 20.48 -9.216 20.48 -20.48 s -9.216 -20.48 -20.48 -20.48 Z M 501.76 266.24 c -11.264 0 -20.48 9.216 -20.48 20.48 s 9.216 20.48 20.48 20.48 c 112.845 0 204.8 91.9552 204.8 204.8 c 0 11.264 9.216 20.48 20.48 20.48 s 20.48 -9.216 20.48 -20.48 c 0 -135.578 -110.182 -245.76 -245.76 -245.76 Z" p-id="2039"></path><path fill="currentColor" d="M 868.966 512.819 c 0 -19.6608 -1.6384 -39.3216 -4.9152 -58.9824 c 48.128 -40.3456 61.0304 -110.797 29.4912 -165.274 c -31.5392 -54.8864 -99.5328 -78.848 -158.72 -56.7296 a 362.127 362.127 0 0 0 -105.062 -60.6208 c -10.8544 -61.6448 -65.536 -107.93 -128.205 -107.93 c -62.6688 0 -117.35 46.2848 -128.205 107.93 c -37.888 13.9264 -73.1136 34.2016 -105.062 60.416 c -59.1872 -22.1184 -126.976 2.048 -158.72 56.7296 c -31.3344 54.4768 -18.6368 124.928 29.4912 165.274 a 356.352 356.352 0 0 0 0 117.965 c -48.128 40.3456 -61.0304 110.797 -29.4912 165.274 c 31.5392 54.6816 99.5328 78.848 158.72 56.7296 c 31.9488 26.2144 67.3792 46.6944 105.472 60.6208 c 11.8784 61.44 65.1264 105.882 127.795 105.882 s 115.917 -44.4416 127.795 -105.882 a 367.616 367.616 0 0 0 105.472 -60.6208 c 59.1872 22.1184 126.976 -2.048 158.72 -56.7296 c 31.3344 -54.4768 18.6368 -124.928 -29.4912 -165.274 c 3.2768 -19.2512 4.9152 -39.1168 4.9152 -58.7776 Z m -17.8176 199.68 c -19.8656 34.6112 -63.0784 49.3568 -100.352 34.816 c -15.1552 -6.144 -32.9728 -2.8672 -46.4896 8.192 c -28.0576 23.1424 -58.9824 40.96 -92.3648 53.248 c -15.9744 5.9392 -27.648 19.2512 -30.5152 35.0208 c -6.7584 39.1168 -40.3456 67.584 -79.872 67.584 s -72.9088 -28.4672 -79.872 -67.584 c -2.6624 -15.7696 -14.336 -29.2864 -30.5152 -35.0208 c -33.3824 -12.0832 -64.3072 -30.1056 -92.3648 -53.0432 c -9.0112 -7.3728 -19.6608 -11.264 -30.5152 -11.264 c -5.5296 0 -10.8544 1.024 -15.9744 3.072 c -37.2736 14.7456 -80.4864 -0.2048 -100.352 -34.816 c -19.8656 -34.2016 -11.264 -78.848 19.6608 -103.834 c 12.6976 -10.24 18.8416 -27.0336 15.9744 -44.2368 a 311.583 311.583 0 0 1 0 -103.219 c 2.8672 -16.9984 -3.2768 -33.9968 -15.9744 -44.2368 c -31.1296 -24.9856 -39.5264 -69.632 -19.6608 -103.834 c 19.8656 -34.6112 63.0784 -49.5616 100.352 -34.816 c 15.1552 5.9392 32.9728 2.8672 46.4896 -8.192 c 27.8528 -23.1424 58.7776 -40.96 91.9552 -53.0432 c 16.384 -5.9392 28.0576 -19.6608 30.5152 -35.84 c 6.144 -39.3216 40.5504 -68.8128 80.0768 -68.8128 s 73.9328 29.696 80.0768 68.8128 c 2.4576 16.1792 14.1312 29.696 30.5152 35.84 c 33.1776 12.0832 64.1024 29.9008 91.9552 53.0432 c 13.5168 11.0592 31.3344 14.1312 46.4896 8.192 c 37.2736 -14.7456 80.4864 0.2048 100.352 34.816 c 19.8656 34.2016 11.264 78.848 -19.6608 103.834 c -12.6976 10.24 -18.8416 27.0336 -15.9744 44.2368 a 311.583 311.583 0 0 1 0 103.219 c -2.8672 16.9984 3.2768 33.9968 15.9744 44.2368 c 31.3344 24.7808 39.936 69.4272 20.0704 103.629 Z" p-id="2040"></path></svg>`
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
    muteBtn.innerHTML = isMuted ? MUTE_ICONS.muted : MUTE_ICONS.unmuted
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

    mobileLauncher.style.display = vis.mobileLauncherVisible ? 'flex' : 'none'
    mobileLauncher.setAttribute('aria-expanded', String(Boolean(vis.widgetVisible)))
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

  showSakanaWidgetBtn.onclick = function () {
    if (userSettings.displayMode === '0') {
      userSettings.displayMode = '1'
      setStorageKey('displayMode', '1')
    }
    if (isMobileViewport()) {
      mobileExpanded = true
    }
    setCollapsed(false)
  }

  mobileLauncher.onclick = function () {
    mobileExpanded = true
    setCollapsed(false)
  }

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
          <option value="0">始终隐藏</option>
          <option value="1">移动端迷你入口（推荐）</option>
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
      padding: 0 2px;
    }
    #sakana-mute-btn.is-muted {
      color: #d94848;
    }
    #sakana-mobile-launcher {
      position: fixed;
      left: 10px;
      bottom: calc(12px + env(safe-area-inset-bottom, 0px));
      z-index: 91;
      width: 40px;
      height: 40px;
      border-radius: 999px;
      border: 1px solid rgba(0, 0, 0, 0.14);
      background: rgba(255, 255, 255, 0.88);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
      display: none;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      cursor: pointer;
      padding: 0;
      touch-action: manipulation;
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
        height: 36px;
        padding: 0 4px;
        gap: 2px;
      }
      #sakana-widget .sakana-widget-ctrl-item {
        width: 36px;
        height: 36px;
        touch-action: manipulation;
      }
      #sakana-widget .sakana-widget-icon {
        width: 20px;
        height: 20px;
      }
    }
  `

  // Main Container (hidden before mount when collapsed or mobile launcher active)
  el.id = 'sakana-widget'
  applyVisibilityState()
  document.body.appendChild(el)
  document.body.appendChild(mobileLauncher)

  css.rel = 'stylesheet'
  css.href = 'https://cdn.jsdelivr.net/npm/sakana-widget-z@1.0.3/lib/sakana.min.css'
  script.type = 'text/javascript'
  script.src = 'https://cdn.jsdelivr.net/npm/sakana-widget-z@1.0.3/lib/sakana.min.js'
  script.async = true

  // Load the widget
  script.onload = function () {
    const takina = SakanaWidget.getCharacter('takina')
    SakanaWidget.registerCharacter('takina-default', takina)
    const initialSize = isMobileViewport() ? MOBILE_WIDGET_SIZE : DESKTOP_WIDGET_SIZE
    widgetInstance = new SakanaWidget({ character: 'takina', size: initialSize }).mount(
      '#sakana-widget',
    )
    patchWidgetAudioAndClose(widgetInstance)
    const ctrlBar = document.getElementsByClassName('sakana-widget-ctrl')[0]
    if (ctrlBar) {
      ctrlBar.appendChild(muteBtn)
      ctrlBar.appendChild(settingBtn)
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
