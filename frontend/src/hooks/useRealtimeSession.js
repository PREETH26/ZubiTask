import { useRef, useState, useCallback, useEffect } from 'react'

const BACKEND_WS_URL = import.meta.env.VITE_BACKEND_WS_URL || 'ws://localhost:3001'
const SESSION_DURATION = 60 // seconds

export function useRealtimeSession({ onToolCall }) {
    const [status, setStatus] = useState('idle')
    const [isSpeaking, setIsSpeaking] = useState(false)
    const [isListening, setIsListening] = useState(false)
    const [timeLeft, setTimeLeft] = useState(SESSION_DURATION)
    const [error, setError] = useState(null)

    const wsRef = useRef(null)
    const audioCtxRef = useRef(null)   // playback AudioContext (24kHz)
    const timerRef = useRef(null)
    const audioQueueRef = useRef([])
    const isPlayingRef = useRef(false)
    const streamRef = useRef(null)
    const micCtxRef = useRef(null)     // mic AudioContext (16kHz)
    const processorRef = useRef(null)

    // --------------------------------------------------
    // Drain the audio queue (PCM16 → Float32 → AudioBuffer)
    // --------------------------------------------------
    const drainQueue = useRef(null)
    drainQueue.current = () => {
        const ctx = audioCtxRef.current
        if (!ctx || audioQueueRef.current.length === 0) {
            isPlayingRef.current = false
            setIsSpeaking(false)
            return
        }
        isPlayingRef.current = true
        setIsSpeaking(true)

        const buf = audioQueueRef.current.shift()
        const source = ctx.createBufferSource()
        source.buffer = buf
        source.connect(ctx.destination)
        source.onended = () => drainQueue.current()
        source.start()
    }

    const playAudioChunk = useCallback(async (base64Data) => {
        const ctx = audioCtxRef.current
        if (!ctx) return
        if (ctx.state === 'suspended') await ctx.resume()

        // Decode base64 → Int16 PCM16 → Float32
        const binary = atob(base64Data)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)

        const int16 = new Int16Array(bytes.buffer)
        const float32 = new Float32Array(int16.length)
        for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768.0

        // Gemini native audio returns PCM at 24kHz
        const audioBuffer = ctx.createBuffer(1, float32.length, 24000)
        audioBuffer.getChannelData(0).set(float32)

        audioQueueRef.current.push(audioBuffer)
        if (!isPlayingRef.current) drainQueue.current()
    }, [])

    // --------------------------------------------------
    // Capture mic at 16kHz and stream PCM16 chunks
    // --------------------------------------------------
    const startMicCapture = useCallback((ws) => {
        navigator.mediaDevices
            .getUserMedia({ audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true } })
            .then((stream) => {
                streamRef.current = stream
                setIsListening(true)

                const micCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 })
                micCtxRef.current = micCtx
                const source = micCtx.createMediaStreamSource(stream)
                const processor = micCtx.createScriptProcessor(4096, 1, 1)
                processorRef.current = processor

                processor.onaudioprocess = (e) => {
                    if (!ws || ws.readyState !== WebSocket.OPEN) return
                    const float32 = e.inputBuffer.getChannelData(0)
                    const int16 = new Int16Array(float32.length)
                    for (let i = 0; i < float32.length; i++) {
                        int16[i] = Math.max(-32768, Math.min(32767, Math.round(float32[i] * 32768)))
                    }

                    const bytes = new Uint8Array(int16.buffer)
                    let binary = ''
                    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i])
                    const base64 = btoa(binary)

                    ws.send(JSON.stringify({ type: 'audio_chunk', data: base64 }))
                }

                source.connect(processor)
                processor.connect(micCtx.destination)
            })
            .catch((err) => {
                console.error('Microphone error:', err)
                setError('Microphone access denied. Please allow microphone access and try again.')
                setStatus('error')
            })
    }, [])

    // --------------------------------------------------
    // Start session
    // --------------------------------------------------
    const startSession = useCallback(() => {
        setError(null)
        setStatus('connecting')
        setTimeLeft(SESSION_DURATION)
        audioQueueRef.current = []
        isPlayingRef.current = false

        // Create AudioContext NOW (inside the click handler = user gesture)
        // This avoids browser autoplay blocking
        if (audioCtxRef.current) {
            audioCtxRef.current.close()
        }
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 })
        audioCtxRef.current.resume()

        const ws = new WebSocket(BACKEND_WS_URL)
        wsRef.current = ws

        ws.onopen = () => console.log('Connected to backend')

        ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data)

                if (msg.type === 'ready') {
                    setStatus('active')
                    // Don't start mic yet — wait for mic_ready (after AI greeting finishes)
                    // Start the 60s countdown timer
                    let secondsLeft = SESSION_DURATION
                    clearInterval(timerRef.current)
                    timerRef.current = setInterval(() => {
                        secondsLeft -= 1
                        setTimeLeft(secondsLeft)
                        if (secondsLeft <= 0) {
                            clearInterval(timerRef.current)
                            endSession()
                        }
                    }, 1000)
                }

                if (msg.type === 'mic_ready') {
                    // AI finished greeting — NOW start mic capture
                    startMicCapture(ws)
                }

                if (msg.type === 'audio') {
                    playAudioChunk(msg.data)
                }

                if (msg.type === 'turn_complete') {
                    setTimeout(() => {
                        if (audioQueueRef.current.length === 0) setIsSpeaking(false)
                    }, 300)
                }

                if (msg.type === 'interrupted') {
                    audioQueueRef.current = []
                    setIsSpeaking(false)
                }

                if (msg.type === 'tool_call') {
                    onToolCall && onToolCall(msg.tool, msg.message)
                }

                if (msg.type === 'error') {
                    setError(msg.message || 'Connection error')
                    setStatus('error')
                }

                if (msg.type === 'session_end') {
                    cleanupSession()
                }
            } catch (err) {
                console.error('Message error:', err)
            }
        }

        ws.onerror = () => {
            setError('Could not connect to backend. Make sure the backend server is running on port 3001.')
            setStatus('error')
        }

        ws.onclose = () => {
            cleanupSession()
        }
    }, [playAudioChunk, startMicCapture, onToolCall])

    const cleanupSession = useCallback(() => {
        clearInterval(timerRef.current)

        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop())
            streamRef.current = null
        }
        if (processorRef.current) {
            processorRef.current.disconnect()
            processorRef.current = null
        }
        if (micCtxRef.current) {
            micCtxRef.current.close()
            micCtxRef.current = null
        }

        audioQueueRef.current = []
        isPlayingRef.current = false
        setIsSpeaking(false)
        setIsListening(false)
        setStatus('ended')
    }, [])

    const endSession = useCallback(() => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'end_session' }))
            wsRef.current.close()
        }
        cleanupSession()
    }, [cleanupSession])

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            clearInterval(timerRef.current)
            if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
            if (wsRef.current) wsRef.current.close()
            if (audioCtxRef.current) audioCtxRef.current.close()
            if (micCtxRef.current) micCtxRef.current.close()
        }
    }, [])

    return {
        status,
        isSpeaking,
        isListening,
        timeLeft,
        error,
        startSession,
        endSession,
    }
}
