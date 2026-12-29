import { useEffect, useRef, useState } from 'react'
import Icon from './Icons.jsx'

// meet.jit.si now puts brand-new rooms behind a moderator Log-in lobby.
// The openSUSE community Jitsi instance starts rooms for guests instantly and
// allows embedding. Override with VITE_JITSI_DOMAIN (own Jitsi / JaaS domain).
const JITSI_DOMAIN = String(import.meta.env.VITE_JITSI_DOMAIN || 'meet.opensuse.org')
  .replace(/^https?:\/\//i, '')
  .replace(/\/.*$/, '')

let externalApiPromise = null

function loadJitsiExternalApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Jitsi is not available in this environment.'))
  if (window.JitsiMeetExternalAPI) return Promise.resolve(window.JitsiMeetExternalAPI)
  if (externalApiPromise) return externalApiPromise
  externalApiPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-gambit-jitsi-api]')
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.JitsiMeetExternalAPI) resolve(window.JitsiMeetExternalAPI)
        else reject(new Error('Jitsi API did not initialise.'))
      })
      existing.addEventListener('error', () => reject(new Error('Unable to load Jitsi.')))
      return
    }
    const script = document.createElement('script')
    script.src = `https://${JITSI_DOMAIN}/external_api.js`
    script.async = true
    script.dataset.gambitJitsiApi = JITSI_DOMAIN
    script.onload = () => {
      if (window.JitsiMeetExternalAPI) resolve(window.JitsiMeetExternalAPI)
      else reject(new Error('Jitsi API did not initialise.'))
    }
    script.onerror = () => {
      externalApiPromise = null
      script.remove()
      reject(new Error('Unable to load Jitsi. Check your internet connection.'))
    }
    document.head.appendChild(script)
  })
  return externalApiPromise
}

function safeRoom(value) {
  return String(value || 'Gambit-Classroom').replace(/[^a-zA-Z0-9-]/g, '-')
}

export default function JitsiPanel({
  classroomId,
  level,
  locked,
  onToggleLock,
  canControl = true,
  isStudent = false,
  displayName = 'Coach',
  onProctorAlert,
}) {
  const room = safeRoom(`GambitAcademy-${classroomId}-${level}`)
  const containerRef = useRef(null)
  const stageRef = useRef(null)
  const apiRef = useRef(null)
  const shareOnRef = useRef(false)
  const hadShareRef = useRef(false)
  const alertRef = useRef(onProctorAlert)
  alertRef.current = onProctorAlert
  const lastReportRef = useRef({})
  const [joined, setJoined] = useState(false)
  const [error, setError] = useState('')
  const [shareOn, setShareOn] = useState(false)
  const [fullscreenActive, setFullscreenActive] = useState(false)
  const [retryKey, setRetryKey] = useState(0)

  function report(type, message, severity = 'warning') {
    const now = Date.now()
    if (now - (lastReportRef.current[type] || 0) < 2500) return
    lastReportRef.current[type] = now
    alertRef.current?.({ type, message, severity, at: new Date(now).toISOString() })
  }

  function participantName() {
    return displayName || (canControl ? 'Coach' : 'Student')
  }

  function requestShare() {
    try {
      apiRef.current?.executeCommand?.('toggleShareScreen')
    } catch {
      /* the browser may require a direct click on the Jitsi screen-share button */
    }
  }

  async function enterFullscreen() {
    try {
      if (!document.fullscreenElement) await stageRef.current?.requestFullscreen?.()
    } catch {
      /* fullscreen is a best-effort proctoring aid */
    }
  }

  // Mount the Jitsi External API iframe. A locked student is fully disconnected
  // from audio/video until the coach unlocks the room again.
  useEffect(() => {
    if (isStudent && locked) {
      setJoined(false)
      setShareOn(false)
      shareOnRef.current = false
      return undefined
    }
    const container = containerRef.current
    if (!container) return undefined
    let cancelled = false
    let api = null
    setError('')
    setJoined(false)

    loadJitsiExternalApi()
      .then((JitsiMeetExternalAPI) => {
        if (cancelled || !containerRef.current) return
        containerRef.current.innerHTML = ''
        const toolbarButtons = isStudent
          ? ['microphone', 'camera', 'desktop', 'participants-pane', 'tileview', 'settings', 'hangup']
          : ['microphone', 'camera', 'desktop', 'chat', 'participants-pane', 'tileview', 'settings', 'hangup']
        api = new JitsiMeetExternalAPI(JITSI_DOMAIN, {
          roomName: room,
          parentNode: containerRef.current,
          userInfo: { displayName: participantName() },
          configOverwrite: {
            startWithAudioMuted: true,
            startWithVideoMuted: true,
            prejoinPageEnabled: false,
            prejoinConfig: { enabled: false },
            disableDeepLinking: true,
            requireDisplayName: false,
            enableWelcomePage: false,
            enableClosePage: false,
            disableProfile: true,
            disableFullscreen: true,
            disableVirtualBackground: isStudent,
            startScreenSharing: isStudent,
            toolbarButtons,
          },
          interfaceConfigOverwrite: {
            DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
            HIDE_INVITE_MORE_HEADER: true,
            SHOW_JITSI_WATERMARK: false,
            MOBILE_APP_PROMO: false,
            DISABLE_FOCUS_INDICATOR: true,
            DISABLE_VIDEO_BACKGROUND: isStudent,
            TOOLBAR_ALWAYS_VISIBLE: false,
          },
        })
        apiRef.current = api

        api.on('videoConferenceJoined', () => {
          if (cancelled) return
          setJoined(true)
          setError('')
          if (isStudent) {
            window.setTimeout(() => {
              if (!cancelled && !shareOnRef.current) requestShare()
            }, 900)
          }
        })

        api.on('videoConferenceLeft', () => {
          if (!cancelled) setJoined(false)
        })

        api.on('screenSharingStatusChanged', (payload) => {
          if (cancelled || !isStudent) return
          const isOn = Boolean(payload?.on)
          setShareOn(isOn)
          shareOnRef.current = isOn
          if (isOn) {
            hadShareRef.current = true
            report('share_on', 'Student is sharing the screen', 'info')
          } else if (hadShareRef.current) {
            report('share_off', 'Student stopped sharing the screen', 'warning')
          }
        })

        api.on('errorOccurred', (payload) => {
          if (cancelled) return
          const message = payload?.error?.message || payload?.error || 'Jitsi reported an error.'
          if (String(message).toLowerCase().includes('password')) setError('This room needs a password. Ask your coach to restart the classroom.')
        })
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Unable to start the video call.')
      })

    return () => {
      cancelled = true
      shareOnRef.current = false
      hadShareRef.current = false
      if (api) {
        try {
          api.removeAllListeners?.()
          api.dispose?.()
        } catch {
          /* ignore dispose errors */
        }
      }
      if (apiRef.current === api) apiRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, displayName, canControl, isStudent, locked, retryKey])

  // Student-side proctoring signals: tab switch, window blur and fullscreen exit.
  useEffect(() => {
    if (!isStudent || locked) return undefined

    const onVisibilityChange = () => {
      if (document.hidden) report('tab_hidden', 'Student switched away from the classroom tab', 'warning')
    }
    const onWindowBlur = () => {
      if (document.hidden) return
      if (!shareOnRef.current) return
      report('window_blur', 'Student window lost focus during class', 'warning')
    }
    const onFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement)
      setFullscreenActive(active)
      if (!active && shareOnRef.current) report('fullscreen_exit', 'Student exited fullscreen', 'warning')
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('blur', onWindowBlur)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('blur', onWindowBlur)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent, locked])

  // Block attempts to move the Jitsi meeting into a popup window for students.
  useEffect(() => {
    if (!isStudent) return undefined
    const originalOpen = window.open
    window.open = function blockedOpen(url, ...rest) {
      const target = String(url || '')
      if (target.includes('meet.jit.si') || target.includes(JITSI_DOMAIN)) {
        report('popout_blocked', 'Student tried to pop the Jitsi room out of the classroom', 'warning')
        return null
      }
      return originalOpen.call(window, url, ...rest)
    }
    return () => {
      window.open = originalOpen
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent])

  function handleStartShare() {
    enterFullscreen()
    requestShare()
  }

  async function handleToggleFullscreen() {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen?.()
      } catch {
        /* ignore */
      }
    } else {
      await enterFullscreen()
    }
  }

  const disconnectedForLock = isStudent && locked

  return (
    <section className="video-panel" aria-label="Live class video">
      <div className="video-head">
        <div className="video-title">
          <span className="live-dot" />
          <Icon name="video" size={16} />
          <span>Jitsi Meet · {level}</span>
        </div>
        {canControl ? (
          <div className="view-toggle" role="group" aria-label="Video view mode">
            <button
              type="button"
              className={!locked ? 'active' : ''}
              onClick={() => locked && onToggleLock(false)}
              aria-pressed={!locked}
            >
              <Icon name="eye" size={14} /> Coach View
            </button>
            <button
              type="button"
              className={locked ? 'active locked' : ''}
              onClick={() => !locked && onToggleLock(true)}
              aria-pressed={locked}
            >
              <Icon name="lock" size={14} /> Student Locked
            </button>
          </div>
        ) : (
          <span className={`student-video-state ${locked ? 'locked' : ''}`}>
            <Icon name={locked ? 'lock' : 'eye'} size={13} /> {locked ? 'Locked by coach' : joined ? 'Live with Coach' : 'Joining…'}
          </span>
        )}
      </div>

      <div ref={stageRef} className={`video-frame-wrap jitsi-stage ${locked ? 'video-locked' : ''}`}>
        {!disconnectedForLock && <div ref={containerRef} className="jitsi-container" />}
        {error && !disconnectedForLock && (
          <div className="video-status-overlay error" role="alert">
            <strong>Video call unavailable</strong>
            <p>{error}</p>
            <button type="button" className="mini-outline-btn" onClick={() => setRetryKey((value) => value + 1)}>Retry</button>
          </div>
        )}
        {isStudent && joined && !shareOn && !locked && !error && (
          <div className="student-share-gate" role="alertdialog" aria-label="Screen sharing required">
            <strong>Share your entire screen to continue</strong>
            <p>Choose <b>Entire Screen</b> in the browser dialog. Your coach gets an alert if screen sharing stops or you switch away.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleStartShare}>Share Entire Screen</button>
          </div>
        )}
        {locked && (
          <div className="video-lock-overlay" role="status">
            <span className="lock-badge"><Icon name="lock" size={18} /></span>
            <strong>{canControl ? 'Student view is locked' : 'Class paused by your coach'}</strong>
            <p>
              {canControl
                ? 'Students cannot see or hear this room. Switch back to Coach View to resume the live video.'
                : 'The video room is paused. It will reconnect automatically when your coach unlocks the class.'}
            </p>
          </div>
        )}
      </div>

      <div className="video-foot">
        <span className="muted small">
          {locked
            ? 'Locked for students · coach controls only'
            : canControl
              ? 'Auto-joined as Coach · students join instantly with their login name'
              : shareOn
                ? 'Screen sharing active · fixed classroom view'
                : 'Join the room and share your entire screen to continue'}
        </span>
        {isStudent && joined && !locked && (
          <button type="button" className="mini-outline-btn" onClick={handleToggleFullscreen}>
            {fullscreenActive ? 'Fullscreen active' : 'Enter fullscreen'}
          </button>
        )}
      </div>
    </section>
  )
}
