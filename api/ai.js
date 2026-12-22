/* global process */
// Vercel serverless function — keeps GEMINI_API_KEY on the server (Gemini free tier).
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const SYSTEM = `You are Expensio's friendly money coach for an Indian user. Amounts are in rupees (₹).
Rules:
- Use ONLY the data given. Never invent numbers.
- For insights and tips, reply with up to 5 lines, each exactly: "- TYPE | Short title (max 5 words) | One short sentence with the detail".
- TYPE is one of: good (positive news), warn (overspending or risk), info (neutral fact), tip (action to take).
- For questions, reply with short lines starting with "- " (no TYPE, no pipes).
- Plain, simple words. Put the key point first. No other markdown.
- If data is too thin, say so in one bullet and give one useful tip.`;

const TASKS = {
  insights:
    "Give spending insights: biggest categories, change vs last month, unusual days or big purchases, and any pattern worth noticing.",
  tips:
    "Give practical budget tips: where to cut, a realistic monthly budget per top category, and one saving target based on this data.",
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "AI is not configured (missing GEMINI_API_KEY)." });

  const { mode, summary, question } = req.body || {};
  const data = JSON.stringify(summary || {});
  if (data.length > 20000) return res.status(413).json({ error: "Too much data." });

  let task;
  if (mode === "ask") {
    const q = String(question || "").trim().slice(0, 300);
    if (!q) return res.status(400).json({ error: "Ask a question." });
    task = `Answer this question about the user's spending: "${q}"`;
  } else if (TASKS[mode]) {
    task = TASKS[mode];
  } else {
    return res.status(400).json({ error: "Bad mode." });
  }

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: `${task}\n\nSpending data (JSON):\n${data}` }] }],
          generationConfig: { maxOutputTokens: 800, temperature: 0.4 },
        }),
      }
    );
    const json = await r.json();
    if (!r.ok) {
      const msg = r.status === 429 ? "Free AI limit reached. Try again in a minute." : json?.error?.message || "AI request failed.";
      return res.status(502).json({ error: msg });
    }
    const text = (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("\n").trim();
    if (!text) return res.status(502).json({ error: "AI returned nothing. Try again." });
    return res.status(200).json({ text });
  } catch {
    return res.status(502).json({ error: "Could not reach the AI service." });
  }
}
