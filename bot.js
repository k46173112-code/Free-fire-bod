const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json());

const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "ff_verify_token";
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;

const PRESETS_PATH = path.join(__dirname, "presets.json");

function loadPresets() {
  try {
    return JSON.parse(fs.readFileSync(PRESETS_PATH, "utf8"));
  } catch {
    return {};
  }
}

function savePresets(data) {
  fs.writeFileSync(PRESETS_PATH, JSON.stringify(data, null, 2));
}

function formatPreset(model, p) {
  return [
    `*${model.toUpperCase()}*`,
    `- General: ${p.general}`,
    `- Red Dot: ${p.redDot}`,
    `- 2x: ${p.x2}`,
    `- 4x: ${p.x4}`,
    `- DPI: ${p.dpi}`,
  ].join("\n");
}

function buildReply(rawText) {
  const text = (rawText || "").trim();
  const lower = text.toLowerCase();
  const presets = loadPresets();

  if (["menu", "help", "start"].includes(lower)) {
    return [
      "*Free Fire Bot v2 Commands*",
      "- `sensi <model>`",
      "- `compare <model A> vs <model B>`",
      "- `add <model> <gen> <red> <x2> <x4> <dpi>`",
      "- `onetap`",
      "- `room`",
    ].join("\n");
  }

  if (lower === "onetap" || lower === "one tap") {
    return [
      "*One-Tap Checklist*",
      "1. Align crosshair near chest/shoulder.",
      "2. Match drag speed to weapon range.",
      "3. Lock fire button size and test in Training Ground.",
      "4. Reset cover/gloo wall immediately after the shot.",
    ].join("\n");
  }

  if (lower === "room") {
    return [
      "*Custom Room Setup*",
      "- Mode: Clash Squad / Bermuda",
      "- Limited Ammo: No (or per match rule)",
      "- Character Skill: Check host rules",
    ].join("\n");
  }

  if (lower.startsWith("compare ")) {
    const parts = lower.replace(/^compare\s+/, "").split(/\s+vs\s+/);
    if (parts.length !== 2) return "Usage: `compare redmi note 13 vs poco x6`";
    const [a, b] = parts.map((s) => s.trim());
    if (!presets[a] || !presets[b]) return "One or both models are missing in presets.";
    return `${formatPreset(a, presets[a])}\n\n${formatPreset(b, presets[b])}`;
  }

  if (lower.startsWith("add ")) {
    const match = text.match(/^add\s+(.+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\S+)$/i);
    if (!match) {
      return "Usage: `add galaxy a55 190 180 170 160 420`";
    }
    const [, model, general, redDot, x2, x4, dpi] = match;
    const key = model.trim().toLowerCase();
    presets[key] = {
      general: Number(general),
      redDot: Number(redDot),
      x2: Number(x2),
      x4: Number(x4),
      dpi: /^\d+$/.test(dpi) ? Number(dpi) : dpi,
    };
    savePresets(presets);
    return `Saved preset for *${key}*.`;
  }

  if (lower.startsWith("sensi ")) {
    const key = lower.replace(/^sensi\s+/, "").trim();
    if (!presets[key]) return `No preset for *${key}*. Use \`add\` to save one.`;
    return formatPreset(key, presets[key]);
  }

  return "Send `menu` for commands.";
}

async function sendWhatsAppText(to, body) {
  const url = `https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body },
    }),
  });
  if (!res.ok) console.error("Send failed:", await res.text());
}

app.get("/webhook", (req, res) => {
  if (
    req.query["hub.mode"] === "subscribe" &&
    req.query["hub.verify_token"] === VERIFY_TOKEN
  ) {
    return res.status(200).send(req.query["hub.challenge"]);
  }
  return res.sendStatus(403);
});

app.post("/webhook", async (req, res) => {
  res.sendStatus(200);
  const msg = req.body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (msg?.type === "text") {
    await sendWhatsAppText(msg.from, buildReply(msg.text.body));
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Bot v2 running on ${PORT}`));
