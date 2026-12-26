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
const authHeader = req.headers.authorization || "";
const token = authHeader.startsWith("Bearer ")
  ? authHeader.slice(7)
  : "";

if(!token){
  return res.status(401).json({
    error: "Authentication required."
  });
}

const { data: userData, error: authError } =
  await supabaseAdmin.auth.getUser(token);

if(authError || !userData.user){
  return res.status(401).json({
    error: "Invalid session."
  });
}

const { data: cloudRecord, error: cloudError } =
  await supabaseAdmin
    .from("lifeai_data")
    .select("data")
    .eq("user_id", userData.user.id)
    .maybeSingle();

if(cloudError) throw cloudError;

const archivedConversations =
  Array.isArray(cloudRecord?.data?.conversations)
    ? cloudRecord.data.conversations
    : [];
const queryWords = message
  .toLowerCase()
  .split(/[^a-zăâîșț0-9]+/i)
  .filter(word => word.length > 4);

const safeRecall = archivedConversations
  .map(conversation => {
    const messages = Array.isArray(conversation.messages)
      ? conversation.messages
      : [];

    const searchableText = [
      conversation.title || "",
      ...messages.map(item => item.content || "")
    ].join(" ").toLowerCase();

    const score = queryWords.reduce(
      (total, word) =>
        total + (searchableText.includes(word) ? 1 : 0),
      0
    );

    return { conversation, messages, score };
  })
  .filter(item => item.score > 0)
  .sort((a, b) => b.score - a.score)
  .slice(0, 3)
  .map(item => ({
    title: item.conversation.title || "Previous conversation",
    messages: item.messages
      .filter(message =>
        ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string"
      )
      .slice(-6)
      .map(message => ({
        role: message.role,
        content: message.content.slice(0, 1200)
      }))
  }));
    console.log(
  "SMART RECALL MATCH COUNT:",
  safeRecall.length
);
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
 ...(safeRecall.length
  ? [{
      role: "user",
      parts: [{
        text:
          "Relevant context from previous conversations with this user:\n" +
          safeRecall.map(conversation =>
            "Conversation: " + conversation.title + "\n" +
            conversation.messages.map(item =>
              item.role + ": " + item.content
            ).join("\n")
          ).join("\n\n")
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
app.delete("/api/account", async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : "";

    if (!token) {
      return res.status(401).json({
        error: "Authentication required."
      });
    }

    const { data: userData, error: authError } =
      await supabaseAdmin.auth.getUser(token);

    if (authError || !userData.user) {
      return res.status(401).json({
        error: "Invalid session."
      });
    }

    const { error: deleteError } =
      await supabaseAdmin.auth.admin.deleteUser(
        userData.user.id
      );

    if (deleteError) throw deleteError;

    res.json({
      success: true,
      message: "Account deleted successfully."
    });

  } catch (error) {
    console.error("Account deletion error:", error.message);

    res.status(500).json({
      error: "Unable to delete account."
    });
  }
});
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`LIFE AI server running on port ${PORT}`);
});
