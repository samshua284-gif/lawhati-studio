const DAILY_LIMIT = 20;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
// nightmareai/real-esrgan is a community model, so predictions must be
// created via POST /v1/predictions with a pinned version id. The
// /v1/models/{owner}/{name}/predictions route is for official models only.
const MODEL_VERSION = "nightmareai/real-esrgan:b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8";
const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 120000;

class ProviderError extends Error {
  constructor(stage, status, detail) {
    super(`${stage}_failed`);
    this.stage = stage;
    this.providerStatus = status ?? null;
    this.providerDetail = detail ?? null;
  }
}

function cleanDetail(text) {
  if (!text) return null;
  // Never echo anything that looks like an API token back to the client.
  const cleaned = String(text).replace(/r8_[A-Za-z0-9]+/g, "[redacted]").trim();
  return cleaned ? cleaned.slice(0, 300) : null;
}

async function providerError(stage, response) {
  let detail = null;
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text);
      detail = cleanDetail(parsed.detail || parsed.title || parsed.error || text);
    } catch {
      detail = cleanDetail(text);
    }
  } catch { /* body unreadable; status alone still identifies the failure */ }
  return new ProviderError(stage, response.status, detail);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), { status, headers: {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, x-lawhati-device",
    "cache-control": "no-store",
    "vary": "Origin"
  }});
}
async function deviceKey(raw) {
  const bytes = new TextEncoder().encode(raw);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function dayKey() { return new Date().toISOString().slice(0, 10); }

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "*";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type, x-lawhati-device",
      "access-control-max-age": "86400",
      "vary": "Origin"
    }});
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        status: "ok",
        service: "lawhati-ai",
        usageStorageConfigured: !!env.USAGE,
        aiProviderConfigured: !!env.REPLICATE_API_TOKEN
      }, 200, origin);
    }
    if (url.pathname === "/v1/download" && request.method === "GET") {
      const target = url.searchParams.get("url");
      let parsed;
      try { parsed = new URL(target); } catch { return json({ error: "invalid_url" }, 400, origin); }
      if (parsed.protocol !== "https:" || parsed.hostname !== "replicate.delivery") return json({ error: "invalid_url" }, 400, origin);
      const image = await fetch(parsed.toString());
      if (!image.ok) return json({ error: "download_failed" }, 502, origin);
      return new Response(image.body, { headers: {
        "content-type": image.headers.get("content-type") || "image/png",
        "content-disposition": 'attachment; filename="lawhati-ai-enhanced.png"',
        "access-control-allow-origin": origin,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff"
      }});
    }
    if (!["/v1/quota", "/v1/enhance"].includes(url.pathname)) return json({ error: "not_found" }, 404, origin);
    if (!env.USAGE) return json({ error: "usage_storage_not_configured" }, 503, origin);
    if (!env.REPLICATE_API_TOKEN) return json({ error: "ai_provider_not_configured" }, 503, origin);
    const device = request.headers.get("X-Lawhati-Device") || "";
    if (!/^[a-zA-Z0-9-]{20,80}$/.test(device)) return json({ error: "device_id_required" }, 400, origin);
    const key = await deviceKey(device);
    const usageKey = `daily:${dayKey()}:${key}`;
    const used = Number(await env.USAGE.get(usageKey) || 0);
    if (request.method === "GET" && url.pathname === "/v1/quota") {
      return json({ limit: DAILY_LIMIT, used, remaining: Math.max(0, DAILY_LIMIT - used), resetsAt: new Date(Date.now() + (86400000 - (Date.now() % 86400000))).toISOString(), timezone: "UTC" }, 200, origin);
    }
    if (request.method !== "POST" || url.pathname !== "/v1/enhance") return json({ error: "method_not_allowed" }, 405, origin);
    if (used >= DAILY_LIMIT) return json({ error: "daily_limit_reached", limit: DAILY_LIMIT, used, remaining: 0, resetsAt: new Date(Date.now() + (86400000 - (Date.now() % 86400000))).toISOString() }, 429, origin);
    let form;
    try { form = await request.formData(); } catch { return json({ error: "invalid_multipart" }, 400, origin); }
    const file = form.get("image");
    const scale = Number(form.get("scale"));
    if (!(file instanceof File) || !ALLOWED_TYPES.has(file.type)) return json({ error: "unsupported_image_type" }, 415, origin);
    if (file.size < 1 || file.size > MAX_UPLOAD_BYTES) return json({ error: "image_too_large", maxBytes: MAX_UPLOAD_BYTES }, 413, origin);
    if (![2, 4].includes(scale)) return json({ error: "invalid_scale" }, 400, origin);

    // Reserve one daily operation before contacting the paid provider.
    await env.USAGE.put(usageKey, String(used + 1), { expirationTtl: 172800 });
    try {
      const filename = file.name || "lawhati-input.png";
      const upload = new FormData();
      upload.append("content", file, filename);
      upload.append("filename", filename);
      upload.append("type", file.type);
      const uploaded = await fetch("https://api.replicate.com/v1/files", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}` },
        body: upload
      });
      if (!uploaded.ok) throw await providerError("provider_upload", uploaded);
      const fileData = await uploaded.json();
      const imageUrl = fileData.urls?.get;
      if (!imageUrl) throw new ProviderError("provider_upload", uploaded.status, "missing file url");

      const predictionResponse = await fetch("https://api.replicate.com/v1/predictions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.REPLICATE_API_TOKEN}`,
          "Content-Type": "application/json",
          Prefer: "wait=60"
        },
        body: JSON.stringify({ version: MODEL_VERSION, input: { image: imageUrl, scale, face_enhance: false } })
      });
      if (!predictionResponse.ok) throw await providerError("provider_prediction", predictionResponse);
      let prediction = await predictionResponse.json();

      // Prefer: wait=60 may still return starting/processing; poll the
      // prediction until it settles instead of failing it immediately.
      const deadline = Date.now() + POLL_TIMEOUT_MS;
      while (prediction.status === "starting" || prediction.status === "processing") {
        if (Date.now() >= deadline) {
          throw new ProviderError("provider_prediction", null, `timed out waiting for prediction (status: ${prediction.status})`);
        }
        await sleep(POLL_INTERVAL_MS);
        const pollUrl = prediction.urls?.get
          || (prediction.id ? `https://api.replicate.com/v1/predictions/${prediction.id}` : null);
        if (!pollUrl) throw new ProviderError("provider_prediction", null, "missing prediction poll url");
        const polled = await fetch(pollUrl, {
          headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}` }
        });
        if (!polled.ok) throw await providerError("provider_poll", polled);
        prediction = await polled.json();
      }
      if (prediction.status !== "succeeded") {
        throw new ProviderError("provider_prediction", null,
          cleanDetail(prediction.error) || `prediction ${prediction.status || "unknown"}`);
      }
      const outputUrl = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
      if (typeof outputUrl !== "string" || !outputUrl.startsWith("https://replicate.delivery/")) {
        throw new ProviderError("provider_prediction", null, "invalid provider output");
      }
      return json({ outputUrl, scale, used: used + 1, remaining: Math.max(0, DAILY_LIMIT - used - 1), limit: DAILY_LIMIT, method: "real-esrgan" }, 200, origin);
    } catch (error) {
      // Failed provider jobs do not consume the user's daily free allowance.
      await env.USAGE.put(usageKey, String(used), { expirationTtl: 172800 });
      // Surface the provider stage/status (401 bad key, 402 no credit,
      // 404 model/version) so failures are diagnosable; never the secret.
      const providerStatus = error instanceof ProviderError ? error.providerStatus : null;
      const providerStage = error instanceof ProviderError ? error.stage : "provider";
      const providerDetail = error instanceof ProviderError ? error.providerDetail : null;
      console.error("enhancement_failed", { providerStage, providerStatus, providerDetail });
      return json({
        error: "enhancement_failed",
        message: "تعذر إكمال التحسين حالياً. لم تُخصم العملية من رصيدك.",
        providerStage,
        providerStatus,
        providerDetail
      }, 502, origin);
    }
  }
};
