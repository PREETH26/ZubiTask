import { useState, useCallback } from 'react'
import { ImageScene } from './components/ImageScene'
import { ConversationPanel } from './components/ConversationPanel'
import { useRealtimeSession } from './hooks/useRealtimeSession'

const CELEBRATION_DURATION = 4000 // ms

function App() {
  const [isCelebrating, setIsCelebrating] = useState(false)
  const [celebrationMessage, setCelebrationMessage] = useState('')

  const handleToolCall = useCallback((tool, message) => {
    if (tool === 'celebrate_moment') {
      setIsCelebrating(true)
      setCelebrationMessage(message || '🌟 You are amazing! 🌟')
      setTimeout(() => {
        setIsCelebrating(false)
        setCelebrationMessage('')
      }, CELEBRATION_DURATION)
    }
  }, [])

  const { status, isSpeaking, isListening, timeLeft, error, startSession, endSession } =
    useRealtimeSession({ onToolCall: handleToolCall })

  return (
    <div className="app">
      <ImageScene
        isActive={status === 'active'}
        isCelebrating={isCelebrating}
        celebrationMessage={celebrationMessage}
      />
      <ConversationPanel
        status={status}
        isSpeaking={isSpeaking}
        isListening={isListening}
        timeLeft={timeLeft}
        error={error}
        onStart={startSession}
        onEnd={endSession}
      />
    </div>
  )
}

export default App
