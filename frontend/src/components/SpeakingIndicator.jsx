export function SpeakingIndicator({ isSpeaking, isListening }) {
    const barCount = 8

    if (isListening && !isSpeaking) {
        return (
            <div className="listening-pulsar">
                <div className="pulsar-ring">
                    <div className="pulsar-ring__inner" />
                    <div className="pulsar-ring__outer" />
                </div>
                <span className="listening-pulsar__text">Listening to you…</span>
            </div>
        )
    }

    return (
        <div className="speaking-indicator">
            {isSpeaking && (
                <span className="speaking-indicator__label">Zubi is talking</span>
            )}
            <div className="speaking-indicator__bars">
                {Array.from({ length: barCount }).map((_, i) => (
                    <div
                        key={i}
                        className={`bar ${isSpeaking ? 'bar--active' : ''}`}
                    />
                ))}
            </div>
        </div>
    )
}
