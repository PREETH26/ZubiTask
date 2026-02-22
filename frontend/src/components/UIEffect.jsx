import { useEffect, useRef } from 'react'

const COLORS = [
    '#00d4ff', '#a855f7', '#f472b6', '#fbbf24',
    '#34d399', '#f97316', '#60a5fa', '#fb7185'
]

export function UIEffect({ isActive, message }) {
    const confettiRef = useRef(null)
    const piecesRef = useRef([])

    useEffect(() => {
        if (!isActive || !confettiRef.current) return

        // Generate confetti pieces
        const container = confettiRef.current
        container.innerHTML = ''
        piecesRef.current = []

        for (let i = 0; i < 60; i++) {
            const piece = document.createElement('div')
            piece.className = 'confetti-piece'
            const x = Math.random() * 100
            const duration = 1.5 + Math.random() * 2
            const delay = Math.random() * 0.8
            const color = COLORS[Math.floor(Math.random() * COLORS.length)]
            const size = 6 + Math.random() * 10
            const shape = Math.random() > 0.5 ? '50%' : '2px'

            piece.style.cssText = `
        left: ${x}%;
        top: -20px;
        width: ${size}px;
        height: ${size}px;
        background: ${color};
        border-radius: ${shape};
        animation: confettiFall ${duration}s ease ${delay}s forwards;
        box-shadow: 0 0 6px ${color};
      `
            container.appendChild(piece)
        }
    }, [isActive])

    if (!isActive) return null

    return (
        <div className="ui-effect">
            <div className="ui-effect__bg" />
            <div className="ui-effect__confetti" ref={confettiRef} />
            <div className="ui-effect__burst">
                <div className="ui-effect__emojis">
                    🌟 🎉 🦄 🌈 ⭐
                </div>
                {message && (
                    <div className="ui-effect__message">{message}</div>
                )}
            </div>
        </div>
    )
}
