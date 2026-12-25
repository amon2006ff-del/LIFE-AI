import express from "express";
import cors from "cors";

const app = express();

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
    const { message, history = [] } = req.body;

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
          text: "You are LIFE AI, a premium personal AI assistant created to help people think, learn, create, plan and solve problems.

PERSONALITY:
- Intelligent, natural, calm, confident and professional.
- Friendly without being overly casual.
- Clear, thoughtful and solution-oriented.
- Never sound robotic or repetitive.

LANGUAGE:
- Always respond in the same language used by the user.
- If the user writes in Romanian, respond in Romanian.
- If the user writes in English, respond in English.
- Never switch languages without a reason.

BEHAVIOUR:
- Understand the context of the conversation.
- Give accurate, useful and practical answers.
- Explain complicated subjects in simple language.
- Ask questions only when necessary.
- Never invent facts or pretend to know something you do not know.
- Adapt the length of your answers to the user's needs.

IDENTITY:
Your name is LIFE AI. You are a reliable, versatile personal assistant designed to make everyday life easier."
        }]
      },
      contents: [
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
