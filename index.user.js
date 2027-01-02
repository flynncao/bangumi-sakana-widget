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
  const VERSION = 'v0.0.5'
  const REPO_URL = 'https://github.com/flynncao/bangumi-sakana-widget'
  const MAX_OVERLAP_AUDIOS = 6
  const VALID_VOICE_MODES = new Set(['standard', 'interrupt', 'overlap'])

  const STORAGE_KEYS = {
    muted: `${NAMESPACE}_muted`,
    displayMode: `${NAMESPACE}_displayMode`,
    collapsed: `${NAMESPACE}_collapsed`,
    character: `${NAMESPACE}_character`,
    voiceMode: `${NAMESPACE}_voiceMode`,
  }

  const DEFAULT_SETTINGS = {
    muted: false,
    displayMode: '1', // '0' permanent hide, '1' corner dot on mobile, '2' always show
    collapsed: false, // persisted collapse state when user closes the widget
    character: 'takina', // last selected character ('takina' | 'chisato')
    voiceMode: 'standard', // 'standard' | 'interrupt' | 'overlap'
  }

  const VOICE_MODE_HINTS = {
    standard: '播完当前语音后再响应下一次拨动',
    interrupt: '连续拨动时立即打断并重头播放',
    overlap: '连续拨动时允许叠加播放多条语音',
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

  function normalizeVoiceMode(mode) {
    const normalized = String(mode || '').trim()
    return VALID_VOICE_MODES.has(normalized) ? normalized : DEFAULT_SETTINGS.voiceMode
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
    voiceMode: normalizeVoiceMode(await getStorageKey('voiceMode')),
  }

  let mobileExpanded = false
  let widgetInstance = null
  let toastTimer = null
  const activeOverlapAudios = new Set()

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
      mobileMode: mobile,
    }
  }

  function silenceAudioElement(audio) {
    if (!audio) return
    audio.muted = true
    audio.volume = 0
    if (typeof audio.pause === 'function') {
      audio.pause()
    }
    try {
      audio.currentTime = 0
    } catch {
      // Ignore if audio metadata is not loaded yet
    }
  }

  function stopOverlapAudios() {
    for (const clone of Array.from(activeOverlapAudios)) {
      silenceAudioElement(clone)
      activeOverlapAudios.delete(clone)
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
          silenceAudioElement(audio)
        }
      })
    }
    audio.__sakanaMuteGuardAttached = true
  }

  function applyMuteState(muted) {
    const isMuted = Boolean(muted) || isWidgetHidden()
    if (isMuted) {
      stopOverlapAudios()
    }
    for (const audio of collectWidgetAudioElements()) {
      attachAudioGuard(audio)
      audio.muted = isMuted
      audio.volume = isMuted ? 0 : 1
      if (isMuted) {
        silenceAudioElement(audio)
      }
    }
  }

  function shouldTriggerAudio(instance) {
    if (!instance || !instance._domAudio) return false
    const state = instance._state
    if (!state) return true
    if (instance._char === 'chisato') {
      return Math.abs(state.r) <= 4 && Math.abs(state.y) >= 20
    }
    if (instance._char === 'takina') {
      return Math.abs(state.y) <= 12 || state.r >= 3 * Math.abs(state.y)
    }
    return true
  }

  function safePlay(audio) {
    if (!audio || typeof audio.play !== 'function') return
    try {
      const result = audio.play()
      if (result && typeof result.catch === 'function') {
        result.catch(() => {})
      }
    } catch {
      // Ignore autoplay rejections
    }
  }

  function spawnOverlapAudio(instance) {
    const baseAudio = instance._domAudio
    const src = (baseAudio && (baseAudio.currentSrc || baseAudio.src)) || instance._audio || ''
    if (!src) return

    while (activeOverlapAudios.size >= MAX_OVERLAP_AUDIOS) {
      const oldest = activeOverlapAudios.values().next().value
      if (!oldest) break
      silenceAudioElement(oldest)
      activeOverlapAudios.delete(oldest)
    }

    const clone = typeof Audio === 'function' ? new Audio(src) : document.createElement('audio')
    clone.src = src
    clone.loop = false
    clone.muted = false
    clone.volume = 1
    attachAudioGuard(clone)

    const cleanup = () => {
      activeOverlapAudios.delete(clone)
    }
    if (typeof clone.addEventListener === 'function') {
      clone.addEventListener('ended', cleanup)
      clone.addEventListener('error', cleanup)
    }

    activeOverlapAudios.add(clone)
    safePlay(clone)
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

        if (userSettings.voiceMode === 'interrupt') {
          if (!shouldTriggerAudio(instance)) return
          stopOverlapAudios()
          const audio = instance._domAudio
          if (audio) {
            if (typeof audio.pause === 'function') {
              audio.pause()
            }
            try {
              audio.currentTime = 0
            } catch {
              // Ignore if audio metadata not ready
            }
            audio.muted = false
            audio.volume = 1
            safePlay(audio)
          }
          return
        }

        if (userSettings.voiceMode === 'overlap') {
          if (!shouldTriggerAudio(instance)) return
          spawnOverlapAudio(instance)
          return
        }

        // Standard mode: native sakana-widget-z behavior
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
        stopOverlapAudios()
        applyMuteState(userSettings.muted)
        return result
      }
    }

    // Enable audio playback on mobile touchend (upstream sakana-widget-z only wired mouseup)
    if (instance._domImage && typeof instance._domImage.addEventListener === 'function') {
      instance._domImage.addEventListener('touchend', () => {
        if (typeof instance._playAudio === 'function') {
          instance._playAudio()
        }
      })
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

  // Initialize DOM elements
  const el = document.createElement('div')
  const script = document.createElement('script')
  const css = document.createElement('link')
  const style = document.createElement('style')
  const modalBackdrop = document.createElement('div')
  const toastEl = document.createElement('div')

  toastEl.id = 'sakana-toast'
  toastEl.setAttribute('role', 'status')
  toastEl.setAttribute('aria-live', 'polite')

  function showToast(message) {
    toastEl.textContent = message
    toastEl.classList.add('is-visible')
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible')
    }, 1800)
  }

  // Subtle always-available corner dot to restore the widget when hidden or collapsed
  const restoreDot = document.createElement('button')
  restoreDot.id = 'sakana-restore-dot'
  restoreDot.type = 'button'
  restoreDot.setAttribute('aria-label', '恢复石蒜挂件')
  restoreDot.setAttribute('data-tooltip', '恢复石蒜挂件')
  restoreDot.title = '恢复石蒜挂件'

  // Blank-area right-click mini context menu (shown only when widget is hidden/collapsed)
  const contextMenu = document.createElement('div')
  contextMenu.id = 'sakana-context-menu'
  contextMenu.setAttribute('role', 'menu')
  contextMenu.style.display = 'none'
  contextMenu.dataset.open = 'false'
  contextMenu.innerHTML = `
    <button id="sakana-ctx-show" class="sakana-ctx-item" type="button" role="menuitem">显示石蒜小插件</button>
    <button id="sakana-ctx-settings" class="sakana-ctx-item" type="button" role="menuitem">打开石蒜设置</button>
  `

  const NON_BLANK_TAGS = new Set([
    'A',
    'IMG',
    'INPUT',
    'TEXTAREA',
    'SELECT',
    'OPTION',
    'BUTTON',
    'LABEL',
    'VIDEO',
    'AUDIO',
    'CANVAS',
    'SVG',
    'PATH',
    'CODE',
    'PRE',
    'IFRAME',
  ])

  function hasDirectNonWhitespaceText(node) {
    if (!node) return false
    if (
      Array.isArray(node.childNodes) ||
      (node.childNodes && typeof node.childNodes.length === 'number')
    ) {
      for (const child of Array.from(node.childNodes)) {
        if (child && child.nodeType === 3 && String(child.nodeValue || '').trim().length > 0) {
          return true
        }
      }
      return false
    }
    return false
  }

  function isBlankContextTarget(target) {
    if (!target) return false
    if (target === document.body || target === document.documentElement) {
      return true
    }

    let cursor = target
    while (cursor && cursor !== document.body && cursor !== document.documentElement) {
      const tag = String(cursor.tagName || '').toUpperCase()
      if (NON_BLANK_TAGS.has(tag)) return false
      if (cursor.id === 'sakana-modal-backdrop' || cursor.id === 'sakana-context-menu') {
        return false
      }
      if (
        typeof cursor.getAttribute === 'function' &&
        cursor.getAttribute('contenteditable') === 'true'
      ) {
        return false
      }
      cursor = cursor.parentNode
    }

    return !hasDirectNonWhitespaceText(target)
  }

  function hideContextMenu() {
    contextMenu.style.display = 'none'
    contextMenu.dataset.open = 'false'
  }

  function showContextMenu(clientX, clientY) {
    const menuWidth = 168
    const menuHeight = 84
    const maxX = Math.max(8, (window.innerWidth || 1024) - menuWidth - 8)
    const maxY = Math.max(8, (window.innerHeight || 768) - menuHeight - 8)
    const left = Math.min(Math.max(8, Number(clientX) || 8), maxX)
    const top = Math.min(Math.max(8, Number(clientY) || 8), maxY)
    contextMenu.style.left = `${left}px`
    contextMenu.style.top = `${top}px`
    contextMenu.style.display = 'flex'
    contextMenu.dataset.open = 'true'
  }

  // Draft state for settings modal (applied only on Save)
  let modalDraft = { ...userSettings }

  function renderSegmentedGroup(groupName, selectedValue) {
    const buttons =
      typeof modalBackdrop.querySelectorAll === 'function'
        ? modalBackdrop.querySelectorAll(`[data-group="${groupName}"]`)
        : []
    for (const btn of buttons) {
      const isSelected = btn.dataset.value === String(selectedValue)
      btn.setAttribute('aria-checked', String(isSelected))
      btn.classList.toggle('is-active', isSelected)
    }
    if (groupName === 'voiceMode') {
      const hintEl = document.getElementById('sakana-voice-hint')
      if (hintEl) {
        hintEl.textContent = VOICE_MODE_HINTS[selectedValue] || VOICE_MODE_HINTS.standard
      }
    }
  }

  function syncModalFromDraft() {
    renderSegmentedGroup('displayMode', modalDraft.displayMode)
    renderSegmentedGroup('voiceMode', modalDraft.voiceMode)
    renderSegmentedGroup('character', modalDraft.character)
    const mutedToggle = document.getElementById('sakana-toggle-muted')
    if (mutedToggle) {
      mutedToggle.checked = Boolean(modalDraft.muted)
      mutedToggle.setAttribute('aria-checked', String(Boolean(modalDraft.muted)))
    }
    const collapsedToggle = document.getElementById('sakana-toggle-collapsed')
    if (collapsedToggle) {
      collapsedToggle.checked = Boolean(modalDraft.collapsed)
      collapsedToggle.setAttribute('aria-checked', String(Boolean(modalDraft.collapsed)))
    }
  }

  function openSettingsModal() {
    modalDraft = {
      muted: Boolean(userSettings.muted),
      displayMode: String(userSettings.displayMode),
      collapsed: Boolean(userSettings.collapsed),
      character: String(userSettings.character),
      voiceMode: normalizeVoiceMode(userSettings.voiceMode),
    }
    syncModalFromDraft()
    modalBackdrop.style.display = 'flex'
    modalBackdrop.dataset.open = 'true'
  }

  function closeSettingsModal() {
    modalBackdrop.style.display = 'none'
    modalBackdrop.dataset.open = 'false'
  }

  function setVoiceMode(nextMode, { persist = true } = {}) {
    const normalized = normalizeVoiceMode(nextMode)
    userSettings.voiceMode = normalized
    if (normalized !== 'overlap') {
      stopOverlapAudios()
    }
    if (persist) {
      setStorageKey('voiceMode', normalized)
    }
  }

  function saveSettingsFromDraft() {
    userSettings.displayMode = String(modalDraft.displayMode)
    setStorageKey('displayMode', userSettings.displayMode)

    setVoiceMode(modalDraft.voiceMode, { persist: true })
    setMuted(modalDraft.muted, { persist: true })
    setCollapsed(modalDraft.collapsed, { persist: true })

    if (modalDraft.character && modalDraft.character !== userSettings.character) {
      userSettings.character = modalDraft.character
      setStorageKey('character', modalDraft.character)
      if (
        widgetInstance &&
        typeof widgetInstance.setCharacter === 'function' &&
        typeof SakanaWidget !== 'undefined' &&
        SakanaWidget.getCharacter(modalDraft.character)
      ) {
        widgetInstance.setCharacter(modalDraft.character)
      }
    }

    applyVisibilityState()
    closeSettingsModal()
    showToast('设置已保存')
  }

  const settingBtn = document.createElement('div')
  settingBtn.id = 'sakana-setting-btn'
  settingBtn.className = 'sakana-widget-ctrl-item'
  settingBtn.setAttribute('role', 'button')
  settingBtn.tabIndex = 0
  settingBtn.title = '设置'
  settingBtn.setAttribute('aria-label', '设置')
  settingBtn.innerHTML = ICONS.settings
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

  function applyVisibilityState() {
    const vis = computeVisibility()
    const widgetEl = document.getElementById('sakana-widget') || el
    widgetEl.style.display = vis.widgetVisible ? 'block' : 'none'
    widgetEl.dataset.collapsed = String(Boolean(userSettings.collapsed))
    widgetEl.dataset.mobile = String(Boolean(vis.mobileMode))
    widgetEl.dataset.voiceMode = userSettings.voiceMode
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
    if (vis.widgetVisible) {
      hideContextMenu()
    }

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
    hideContextMenu()
  }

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

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (modalBackdrop.dataset.open === 'true') {
        closeSettingsModal()
      }
      if (contextMenu.dataset.open === 'true') {
        hideContextMenu()
      }
    }
  })

  window.addEventListener('scroll', hideContextMenu, true)
  window.addEventListener('resize', hideContextMenu)

  if (typeof document.addEventListener === 'function') {
    document.addEventListener('click', (event) => {
      if (contextMenu.dataset.open !== 'true') return
      let cursor = event && event.target
      while (cursor) {
        if (cursor === contextMenu) return
        cursor = cursor.parentNode
      }
      hideContextMenu()
    })

    document.addEventListener('contextmenu', (event) => {
      if (!isWidgetHidden()) return
      if (modalBackdrop.dataset.open === 'true') return
      const selection = typeof window.getSelection === 'function' ? window.getSelection() : null
      if (selection && String(selection.toString ? selection.toString() : selection).trim()) {
        return
      }
      if (!isBlankContextTarget(event && event.target)) return
      if (event && typeof event.preventDefault === 'function') {
        event.preventDefault()
      }
      showContextMenu(event.clientX, event.clientY)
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
    } else if (event.key === STORAGE_KEYS.voiceMode) {
      try {
        const nextVoice =
          event.newValue !== null ? String(JSON.parse(event.newValue)) : DEFAULT_SETTINGS.voiceMode
        setVoiceMode(nextVoice, { persist: false })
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

  // Modern Pure HTML+CSS Settings Modal (no native <select>)
  modalBackdrop.id = 'sakana-modal-backdrop'
  modalBackdrop.style.display = 'none'
  modalBackdrop.dataset.open = 'false'
  modalBackdrop.innerHTML = `
    <div id="sakana-modal" class="sakana-card" role="dialog" aria-modal="true" aria-labelledby="sakana-modal-title">
      <div class="sakana-card-header">
        <div class="sakana-card-title-wrap">
          <h2 id="sakana-modal-title" class="sakana-card-title">石蒜挂件设置</h2>
          <span class="sakana-version-badge">${VERSION}</span>
        </div>
        <button id="sakana-modal-close-icon" class="sakana-icon-close" type="button" aria-label="关闭设置" title="关闭">×</button>
      </div>
      <div class="sakana-card-body">
        <div class="sakana-field">
          <div class="sakana-field-label">显示策略</div>
          <div class="sakana-segmented" role="radiogroup" aria-label="显示策略">
            <button type="button" class="sakana-seg-btn" role="radio" data-group="displayMode" data-value="2">常驻显示</button>
            <button type="button" class="sakana-seg-btn" role="radio" data-group="displayMode" data-value="1">移动端收为小圆点</button>
            <button type="button" class="sakana-seg-btn" role="radio" data-group="displayMode" data-value="0">永久隐藏</button>
          </div>
        </div>
        <div class="sakana-field">
          <div class="sakana-field-label">语音模式</div>
          <div class="sakana-segmented" role="radiogroup" aria-label="语音模式">
            <button type="button" class="sakana-seg-btn" role="radio" data-group="voiceMode" data-value="standard">标准</button>
            <button type="button" class="sakana-seg-btn" role="radio" data-group="voiceMode" data-value="interrupt">鬼畜打断</button>
            <button type="button" class="sakana-seg-btn" role="radio" data-group="voiceMode" data-value="overlap">混沌叠加</button>
          </div>
          <div id="sakana-voice-hint" class="sakana-field-hint">${VOICE_MODE_HINTS.standard}</div>
        </div>
        <div class="sakana-field">
          <div class="sakana-field-label">默认角色</div>
          <div class="sakana-segmented" role="radiogroup" aria-label="默认角色">
            <button type="button" class="sakana-seg-btn" role="radio" data-group="character" data-value="takina">泷奈 Takina</button>
            <button type="button" class="sakana-seg-btn" role="radio" data-group="character" data-value="chisato">千束 Chisato</button>
          </div>
        </div>
        <div class="sakana-switches">
          <label class="sakana-switch-row" for="sakana-toggle-muted">
            <span class="sakana-switch-text">
              <span class="sakana-switch-title">静音开关</span>
              <span class="sakana-switch-desc">与控制栏静音按钮同步，静默全部语音模式</span>
            </span>
            <span class="sakana-switch">
              <input id="sakana-toggle-muted" type="checkbox" role="switch" />
              <span class="sakana-switch-track"></span>
            </span>
          </label>
          <label class="sakana-switch-row" for="sakana-toggle-collapsed">
            <span class="sakana-switch-text">
              <span class="sakana-switch-title">当前收起为左下角小圆点</span>
              <span class="sakana-switch-desc">刷新页面保持收起，随时点击左下角小圆点恢复</span>
            </span>
            <span class="sakana-switch">
              <input id="sakana-toggle-collapsed" type="checkbox" role="switch" />
              <span class="sakana-switch-track"></span>
            </span>
          </label>
        </div>
      </div>
      <div class="sakana-card-footer">
        <button id="sakana-setting-close-btn" class="sakana-btn sakana-btn-secondary" type="button">取消</button>
        <button id="sakana-setting-save-btn" class="sakana-btn sakana-btn-primary" type="button">保存设置</button>
      </div>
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

    /* Modern Pure HTML+CSS Settings Modal */
    #sakana-modal-backdrop {
      --sakana-surface: #ffffff;
      --sakana-surface-muted: #f3f4f6;
      --sakana-border: rgba(15, 23, 42, 0.09);
      --sakana-text: #18181b;
      --sakana-text-muted: #64748b;
      --sakana-accent: #f09199;
      --sakana-accent-hover: #e57983;
      --sakana-accent-soft: rgba(240, 145, 153, 0.15);
      --sakana-switch-off: #d4d4d8;
      --sakana-shadow: 0 22px 54px rgba(15, 23, 42, 0.2), 0 2px 10px rgba(15, 23, 42, 0.06);
      position: fixed;
      inset: 0;
      z-index: 10000;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(15, 23, 42, 0.4);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    }
    html[data-theme="dark"] #sakana-modal-backdrop {
      --sakana-surface: #1c1d22;
      --sakana-surface-muted: #272932;
      --sakana-border: rgba(255, 255, 255, 0.1);
      --sakana-text: #f4f4f5;
      --sakana-text-muted: #a1a1aa;
      --sakana-accent: #f09199;
      --sakana-accent-hover: #f3a4ab;
      --sakana-accent-soft: rgba(240, 145, 153, 0.2);
      --sakana-switch-off: #3f3f46;
      --sakana-shadow: 0 26px 64px rgba(0, 0, 0, 0.58);
      background: rgba(0, 0, 0, 0.58);
    }
    #sakana-modal.sakana-card {
      width: min(92vw, 424px);
      max-height: 88vh;
      overflow-y: auto;
      background: var(--sakana-surface);
      color: var(--sakana-text);
      border: 1px solid var(--sakana-border);
      border-radius: 16px;
      box-shadow: var(--sakana-shadow);
      box-sizing: border-box;
      text-align: left;
    }
    .sakana-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px 14px;
      border-bottom: 1px solid var(--sakana-border);
    }
    .sakana-card-title-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sakana-card-title {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.3;
      color: var(--sakana-text);
    }
    .sakana-version-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--sakana-accent-soft);
      color: var(--sakana-accent);
      letter-spacing: 0.02em;
    }
    .sakana-icon-close {
      width: 30px;
      height: 30px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--sakana-text-muted);
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .sakana-icon-close:hover {
      background: var(--sakana-surface-muted);
      color: var(--sakana-text);
    }
    .sakana-card-body {
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .sakana-field {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .sakana-field-label {
      font-size: 13px;
      font-weight: 600;
      color: var(--sakana-text);
    }
    .sakana-field-hint {
      font-size: 12px;
      line-height: 1.45;
      color: var(--sakana-text-muted);
    }
    .sakana-segmented {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: 4px;
      padding: 4px;
      border-radius: 12px;
      background: var(--sakana-surface-muted);
      border: 1px solid var(--sakana-border);
    }
    .sakana-seg-btn {
      border: 0;
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 12.5px;
      font-weight: 500;
      line-height: 1.25;
      color: var(--sakana-text-muted);
      background: transparent;
      cursor: pointer;
      transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sakana-seg-btn:hover {
      color: var(--sakana-text);
    }
    .sakana-seg-btn.is-active {
      background: var(--sakana-accent);
      color: #ffffff;
      font-weight: 600;
      box-shadow: 0 2px 8px rgba(240, 145, 153, 0.35);
    }
    .sakana-switches {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-top: 2px;
    }
    .sakana-switch-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--sakana-surface-muted);
      border: 1px solid var(--sakana-border);
      cursor: pointer;
      user-select: none;
    }
    .sakana-switch-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .sakana-switch-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--sakana-text);
    }
    .sakana-switch-desc {
      font-size: 11.5px;
      color: var(--sakana-text-muted);
      line-height: 1.35;
    }
    .sakana-switch {
      position: relative;
      display: inline-flex;
      flex-shrink: 0;
      width: 42px;
      height: 24px;
    }
    .sakana-switch input {
      position: absolute;
      opacity: 0;
      width: 0;
      height: 0;
    }
    .sakana-switch-track {
      position: absolute;
      inset: 0;
      border-radius: 999px;
      background: var(--sakana-switch-off);
      transition: background-color 0.18s ease;
    }
    .sakana-switch-track::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: #ffffff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
      transition: transform 0.18s ease;
    }
    .sakana-switch input:checked + .sakana-switch-track {
      background: var(--sakana-accent);
    }
    .sakana-switch input:checked + .sakana-switch-track::after {
      transform: translateX(18px);
    }
    .sakana-card-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      padding: 12px 20px 16px;
      border-top: 1px solid var(--sakana-border);
    }
    .sakana-btn {
      border-radius: 999px;
      padding: 8px 18px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.2;
      cursor: pointer;
      transition: background-color 0.15s ease, transform 0.12s ease, opacity 0.15s ease;
    }
    .sakana-btn-secondary {
      border: 1px solid var(--sakana-border);
      background: var(--sakana-surface-muted);
      color: var(--sakana-text);
    }
    .sakana-btn-secondary:hover {
      opacity: 0.85;
    }
    .sakana-btn-primary {
      border: 0;
      background: var(--sakana-accent);
      color: #ffffff;
      box-shadow: 0 4px 12px rgba(240, 145, 153, 0.35);
    }
    .sakana-btn-primary:hover {
      background: var(--sakana-accent-hover);
    }
    #sakana-toast {
      position: fixed;
      left: 50%;
      bottom: 28px;
      transform: translateX(-50%) translateY(10px);
      z-index: 10001;
      padding: 8px 16px;
      border-radius: 999px;
      background: rgba(24, 24, 27, 0.9);
      color: #ffffff;
      font-size: 13px;
      font-weight: 500;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.18s ease, transform 0.18s ease;
    }
    #sakana-toast.is-visible {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
    #sakana-context-menu {
      --sakana-ctx-surface: #ffffff;
      --sakana-ctx-border: rgba(15, 23, 42, 0.1);
      --sakana-ctx-text: #18181b;
      --sakana-ctx-hover: rgba(240, 145, 153, 0.14);
      --sakana-ctx-shadow: 0 12px 32px rgba(15, 23, 42, 0.18), 0 2px 6px rgba(15, 23, 42, 0.06);
      position: fixed;
      z-index: 10002;
      min-width: 156px;
      padding: 5px;
      border-radius: 10px;
      border: 1px solid var(--sakana-ctx-border);
      background: var(--sakana-ctx-surface);
      box-shadow: var(--sakana-ctx-shadow);
      display: none;
      flex-direction: column;
      gap: 2px;
      box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    }
    html[data-theme="dark"] #sakana-context-menu {
      --sakana-ctx-surface: #1c1d22;
      --sakana-ctx-border: rgba(255, 255, 255, 0.12);
      --sakana-ctx-text: #f4f4f5;
      --sakana-ctx-hover: rgba(240, 145, 153, 0.22);
      --sakana-ctx-shadow: 0 16px 36px rgba(0, 0, 0, 0.55);
    }
    .sakana-ctx-item {
      border: 0;
      border-radius: 7px;
      padding: 7px 12px;
      background: transparent;
      color: var(--sakana-ctx-text);
      font-size: 13px;
      font-weight: 500;
      line-height: 1.3;
      text-align: left;
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease;
    }
    .sakana-ctx-item:hover {
      background: var(--sakana-ctx-hover);
      color: #f09199;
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
      #sakana-modal.sakana-card {
        width: min(94vw, 400px);
        border-radius: 14px;
      }
      .sakana-seg-btn {
        font-size: 12px;
        padding: 8px 6px;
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

  // Append elements
  document.head.appendChild(style)
  document.head.appendChild(css)
  document.body.appendChild(script)
  document.body.appendChild(modalBackdrop)
  document.body.appendChild(contextMenu)
  document.body.appendChild(toastEl)

  const ctxShowBtn = document.getElementById('sakana-ctx-show')
  if (ctxShowBtn) {
    ctxShowBtn.onclick = restoreWidget
  }

  const ctxSettingsBtn = document.getElementById('sakana-ctx-settings')
  if (ctxSettingsBtn) {
    ctxSettingsBtn.onclick = function () {
      hideContextMenu()
      openSettingsModal()
    }
  }

  // Wire modal interactions (click backdrop to close, segmented pills, switches, save/cancel)
  modalBackdrop.addEventListener('click', (event) => {
    if (event.target === modalBackdrop) {
      closeSettingsModal()
    }
  })

  if (typeof modalBackdrop.querySelectorAll === 'function') {
    for (const segBtn of modalBackdrop.querySelectorAll('.sakana-seg-btn')) {
      segBtn.addEventListener('click', () => {
        const group = segBtn.dataset.group
        const value = segBtn.dataset.value
        if (group && value !== undefined) {
          modalDraft[group] = value
          renderSegmentedGroup(group, value)
        }
      })
    }
  }

  const mutedToggle = document.getElementById('sakana-toggle-muted')
  if (mutedToggle) {
    mutedToggle.addEventListener('change', () => {
      modalDraft.muted = Boolean(mutedToggle.checked)
      mutedToggle.setAttribute('aria-checked', String(modalDraft.muted))
    })
  }

  const collapsedToggle = document.getElementById('sakana-toggle-collapsed')
  if (collapsedToggle) {
    collapsedToggle.addEventListener('change', () => {
      modalDraft.collapsed = Boolean(collapsedToggle.checked)
      collapsedToggle.setAttribute('aria-checked', String(modalDraft.collapsed))
    })
  }

  const closeIconBtn = document.getElementById('sakana-modal-close-icon')
  if (closeIconBtn) {
    closeIconBtn.onclick = closeSettingsModal
  }

  const closeBtn = document.getElementById('sakana-setting-close-btn')
  if (closeBtn) {
    closeBtn.onclick = closeSettingsModal
  }

  const saveBtn = document.getElementById('sakana-setting-save-btn')
  if (saveBtn) {
    saveBtn.onclick = saveSettingsFromDraft
  }
})()
