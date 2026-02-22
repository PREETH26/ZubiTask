require("dotenv").config();
const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_WS_URL = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${GEMINI_API_KEY}`;

// ── System prompt ──────────────────────────────────────────────────────────────
// NOTE: No client_content greeting trigger used. Model responds to the child's
// first voice input. This avoids the long-monologue issue.
const SYSTEM_PROMPT = `You are Zubi, a very friendly AI buddy chatting with a young child (ages 4-8).
You are looking at a colorful underwater ocean picture (cartoon fish, coral, happy octopus, glowing jellyfish).

IMPORTANT RULES:
- When you first hear any sound from the user, immediately greet them warmly and ask ONE question about the picture. Keep it to 2 sentences MAX.
- For EVERY response after that: maximum 2 SHORT sentences. Never more.
- Use very simple words. Be warm, fun and enthusiastic.
- Ask ONE simple question per response.
- When the child says something sweet or exciting, call celebrate_moment tool.
- After about 50 seconds, say a quick goodbye in 1 sentence.
- NEVER talk about anything scary or inappropriate.`;

wss.on("connection", (clientWs) => {
    console.log("Frontend client connected");

    let geminiWs = null;
    let isGeminiReady = false;

    // Connect to Gemini Live API
    geminiWs = new WebSocket(GEMINI_WS_URL);

    geminiWs.on("open", () => {
        console.log("Connected to Gemini Live API");

        // Minimal setup — no realtime_input_config or thinking_config
        // to avoid unsupported fields causing 1008
        const setupMessage = {
            setup: {
                model: "models/gemini-2.5-flash-native-audio-preview-12-2025",
                generation_config: {
                    response_modalities: ["AUDIO"],
                    speech_config: {
                        voice_config: {
                            prebuilt_voice_config: {
                                voice_name: "Aoede",
                            },
                        },
                    },
                },
                system_instruction: {
                    parts: [{ text: SYSTEM_PROMPT }],
                },
                tools: [
                    {
                        function_declarations: [
                            {
                                name: "celebrate_moment",
                                description:
                                    "Call this when the child says something sweet, funny or exciting. Shows them a fun confetti animation!",
                                parameters: {
                                    type: "object",
                                    properties: {
                                        message: {
                                            type: "string",
                                            description: "Short celebratory message like 'You are amazing!'",
                                        },
                                    },
                                    required: ["message"],
                                },
                            },
                        ],
                    },
                ],
            },
        };

        geminiWs.send(JSON.stringify(setupMessage));
    });

    geminiWs.on("message", (data) => {
        try {
            const message = JSON.parse(data.toString());
            console.log("[Gemini]", Object.keys(message).join(", "));

            // ── Setup complete ──────────────────────────────
            if (message.setupComplete !== undefined) {
                console.log("✅ Setup complete — enabling mic immediately");
                isGeminiReady = true;
                // Tell frontend: session ready AND mic can start
                // (no greeting trigger — user speaks first, Zubi responds)
                clientWs.send(JSON.stringify({ type: "ready" }));
                clientWs.send(JSON.stringify({ type: "mic_ready" }));
                return;
            }

            // ── Tool calls ──────────────────────────────────
            if (message.toolCall) {
                const fc = message.toolCall?.functionCalls?.[0];
                console.log("🔧 Tool call:", fc?.name);
                if (fc?.name === "celebrate_moment") {
                    const args = typeof fc.args === "string" ? JSON.parse(fc.args) : fc.args;
                    clientWs.send(
                        JSON.stringify({
                            type: "tool_call",
                            tool: "celebrate_moment",
                            message: args.message || "You are amazing!",
                        })
                    );
                    geminiWs.send(
                        JSON.stringify({
                            tool_response: {
                                function_responses: [
                                    {
                                        id: fc.id,
                                        name: fc.name,
                                        response: { result: { string_value: "Celebration shown!" } },
                                    },
                                ],
                            },
                        })
                    );
                }
                return;
            }

            // ── Server content (audio + signals) ───────────
            if (message.serverContent) {
                const sc = message.serverContent;

                if (sc.modelTurn?.parts) {
                    for (const part of sc.modelTurn.parts) {
                        if (part.inlineData?.mimeType?.startsWith("audio/")) {
                            console.log("🎵", part.inlineData.mimeType, "len:", part.inlineData.data?.length);
                            clientWs.send(
                                JSON.stringify({
                                    type: "audio",
                                    data: part.inlineData.data,
                                    mimeType: part.inlineData.mimeType,
                                })
                            );
                        }
                    }
                }

                if (sc.turnComplete) {
                    console.log("✓ Turn complete");
                    clientWs.send(JSON.stringify({ type: "turn_complete" }));
                }

                if (sc.interrupted) {
                    console.log("⚡ Interrupted");
                    clientWs.send(JSON.stringify({ type: "interrupted" }));
                }
            }
        } catch (err) {
            console.error("Error parsing Gemini message:", err);
        }
    });

    geminiWs.on("error", (err) => {
        console.error("Gemini WS error:", err.message);
        clientWs.send(JSON.stringify({ type: "error", message: "Gemini connection error" }));
    });

    geminiWs.on("close", (code, reason) => {
        console.log("Gemini WS closed:", code, reason.toString());
        if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: "session_end" }));
        }
    });

    // ── Messages from frontend ──────────────────────────
    clientWs.on("message", (data) => {
        try {
            const msg = JSON.parse(data.toString());

            if (msg.type === "audio_chunk") {
                if (!isGeminiReady || !geminiWs || geminiWs.readyState !== WebSocket.OPEN) return;
                // Use `audio` field format (correct for native audio model)
                geminiWs.send(
                    JSON.stringify({
                        realtimeInput: {
                            audio: {
                                data: msg.data,
                                mimeType: "audio/pcm;rate=16000",
                            },
                        },
                    })
                );
            } else if (msg.type === "end_session") {
                if (geminiWs?.readyState === WebSocket.OPEN) geminiWs.close();
            }
        } catch (err) {
            console.error("Client message error:", err);
        }
    });

    clientWs.on("close", () => {
        console.log("Frontend disconnected");
        if (geminiWs?.readyState === WebSocket.OPEN) geminiWs.close();
    });

    clientWs.on("error", (err) => console.error("Client WS error:", err));
});

app.get("/health", (req, res) => {
    res.json({ status: "ok", key: !!GEMINI_API_KEY });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`\n🚀 Zubi Backend on http://localhost:${PORT}`);
    console.log("📡 WebSocket ready");
    if (!GEMINI_API_KEY || GEMINI_API_KEY === "your_gemini_api_key_here") {
        console.warn("⚠️  Set GEMINI_API_KEY in backend/.env\n");
    } else {
        console.log("✅ Gemini API key loaded\n");
    }
});
