const SESSION_DURATION = 60

export function TimerDisplay({ timeLeft, status }) {
    const minutes = Math.floor(timeLeft / 60)
    const seconds = timeLeft % 60
    const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    const percentage = (timeLeft / SESSION_DURATION) * 100

    const colorClass =
        timeLeft > 20
            ? 'timer-display__time--normal'
            : timeLeft > 10
                ? 'timer-display__time--warning'
                : 'timer-display__time--danger'

    const barBackground =
        timeLeft > 20
            ? 'linear-gradient(90deg, #00d4ff, #a855f7)'
            : timeLeft > 10
                ? 'linear-gradient(90deg, #fbbf24, #f97316)'
                : 'linear-gradient(90deg, #ef4444, #f472b6)'

    if (status === 'idle' || status === 'connecting') {
        return (
            <div className="timer-display">
                <span className="timer-display__icon">⏱️</span>
                <span className="timer-display__time timer-display__time--normal">
                    01:00
                </span>
                <span className="timer-display__label">1-Min Chat</span>
                <div className="timer-display__bar" style={{ width: '100%' }} />
            </div>
        )
    }

    return (
        <div className="timer-display">
            <span className="timer-display__icon">
                {timeLeft <= 10 ? '⚡' : '⏰'}
            </span>
            <span className={`timer-display__time ${colorClass}`}>
                {formatted}
            </span>
            <span className="timer-display__label">remaining</span>
            <div
                className="timer-display__bar"
                style={{ width: `${percentage}%`, background: barBackground }}
            />
        </div>
    )
}
