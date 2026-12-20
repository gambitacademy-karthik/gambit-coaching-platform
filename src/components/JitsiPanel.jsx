import Icon from './Icons.jsx'

function safeRoom(value) {
  return String(value || 'Gambit-Classroom').replace(/[^a-zA-Z0-9-]/g, '-')
}

export default function JitsiPanel({ classroomId, level, locked, onToggleLock, canControl = true }) {
  const room = safeRoom(`GambitAcademy-${classroomId}-${level}`)
  const url = `https://meet.jit.si/${room}#config.prejoinPageEnabled=false&config.startWithAudioMuted=true&config.startWithVideoMuted=true&config.disableDeepLinking=true`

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
            <Icon name={locked ? 'lock' : 'eye'} size={13} /> {locked ? 'Locked by coach' : 'Live for students'}
          </span>
        )}
      </div>

      <div className={`video-frame-wrap ${locked ? 'video-locked' : ''}`}>
        <iframe
          key={room}
          title={`Jitsi Meet room ${room}`}
          src={url}
          allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write"
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer"
        />
        {locked && (
          <div className="video-lock-overlay" role="status">
            <span className="lock-badge"><Icon name="lock" size={18} /></span>
            <strong>Student view is locked</strong>
            <p>Students cannot see or hear this room. Switch back to Coach View to resume the live video.</p>
          </div>
        )}
      </div>

      <div className="video-foot">
        <span className="muted small">
          {locked ? 'Locked for students · coach controls only' : 'Students can see and hear the room'}
        </span>
        <a className="text-link small" href={`https://meet.jit.si/${room}`} target="_blank" rel="noreferrer noopener">
          Open in new tab ↗
        </a>
      </div>
    </section>
  )
}
