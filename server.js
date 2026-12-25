import express from "express";
import cors from "cors";
import { createClient } from "@supabase/supabase-js";
const app = express();
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => {
  res.json({ status: "LIFE AI backend online" });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/chat", async (req, res) => {
  console.log("LIFE AI CHAT REQUEST RECEIVED");
  try {
    const { message, history = [], memory = [] } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "API key is not configured."
      });
    }

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }


    const safeHistory = Array.isArray(history)
      ? history.slice(-10).filter(item =>
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string"
        )
      : [];

    const geminiResponse = await fetch(
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": process.env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{
          text: "You are LIFE AI, a premium personal AI assistant. Be intelligent, natural, friendly, calm and professional. Always respond in the same language as the user. If the user writes in Romanian, respond in Romanian. Understand conversation context, provide accurate and practical answers, explain complex topics simply, and never invent information. Be helpful, thoughtful and solution-oriented. Your identity is LIFE AI, a reliable assistant designed to make everyday life easier."
        }]
      },
      contents: [...(Array.isArray(memory) && memory.length
  ? [{
      role: "user",
      parts: [{
        text: "Important information to remember about the user:\n" + memory.join("\n")
      }]
    }]
  : []),
        ...safeHistory.map(item => ({
          role: item.role === "assistant" ? "model" : "user",
          parts: [{ text: item.content }]
        })),
        {
          role: "user",
          parts: [{ text: message.trim() }]
        }
      ]
    })
  }
);

const geminiData = await geminiResponse.json();

if (!geminiResponse.ok) {
  throw new Error(
    geminiData.error?.message || "Gemini request failed"
  );
}

const reply = geminiData.candidates?.[0]?.content?.parts
  ?.map(part => part.text || "")
  .join("");

if (!reply) {
  throw new Error("Gemini returned an empty response.");
}

res.json({ reply });


  } catch (error) {
    console.error("LIFE AI error:", error.message);

    res.status(500).json({
      error: "LIFE AI could not process your message."
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`LIFE AI server running on port ${PORT}`);
});
