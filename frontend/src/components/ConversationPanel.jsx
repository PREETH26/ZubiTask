import { SpeakingIndicator } from './SpeakingIndicator'
import { TimerDisplay } from './TimerDisplay'

const STATUS_MESSAGES = {
    idle: '👋 Hi! Press the button to start chatting with Zubi!',
    connecting: '🔄 Connecting to Zubi… please wait!',
    active: '🎤 Say "Hello Zubi!" to start the chat!',
    ended: '🎊 Great chat! You were amazing!',
    error: null,
}

export function ConversationPanel({
    status,
    isSpeaking,
    isListening,
    timeLeft,
    error,
    onStart,
    onEnd,
}) {
    const isActive = status === 'active'
    const isConnecting = status === 'connecting'
    const isEnded = status === 'ended'

    const btnClass = isActive
        ? 'btn-start btn-start--active'
        : isConnecting
            ? 'btn-start btn-start--connecting'
            : 'btn-start btn-start--idle'

    const btnLabel = isActive
        ? 'End Chat'
        : isConnecting
            ? 'Connecting…'
            : isEnded
                ? 'Chat Again! 🎙️'
                : 'Talk to Zubi! 🎙️'

    const btnIcon = isActive ? '🛑' : isConnecting ? '⏳' : '🎙️'

    const handleClick = () => {
        if (isActive) onEnd()
        else if (!isConnecting) onStart()
    }

    return (
        <div className="conversation-panel">
            {/* Header */}
            <div className="panel-header">
                <div className="panel-header__avatar">🐠</div>
                <div className="panel-header__info">
                    <div className="panel-header__name">Zubi</div>
                    <div className="panel-header__tagline">
                        Your friendly underwater AI pal 🌊
                    </div>
                </div>
            </div>

            {/* Timer */}
            <TimerDisplay timeLeft={timeLeft} status={status} />

            {/* Status */}
            <div className="status-card">
                <div className="status-card__label">Status</div>
                <div className="status-card__message">
                    {error ? (
                        <span style={{ color: '#fca5a5' }}>⚠️ {error}</span>
                    ) : (
                        STATUS_MESSAGES[status] || STATUS_MESSAGES.idle
                    )}
                </div>
                <SpeakingIndicator isSpeaking={isSpeaking} isListening={isListening && isActive} />
            </div>

            {/* Instructions (only when idle or ended) */}
            {(status === 'idle' || status === 'ended') && (
                <div className="info-card">
                    <span className="info-card__icon">💡</span>
                    <div className="info-card__text">
                        Click the button below, then <b>speak into your microphone</b>.
                        Zubi will ask you fun questions about the ocean picture.
                        The chat lasts <b>60 seconds</b>. Have fun! 🐟
                    </div>
                </div>
            )}

            {/* Controls */}
            <div className="controls">
                <button
                    id="session-btn"
                    className={btnClass}
                    onClick={handleClick}
                    disabled={isConnecting}
                >
                    <span className="btn-start__icon">{btnIcon}</span>
                    {btnLabel}
                </button>
            </div>

        </div>
    )
}
