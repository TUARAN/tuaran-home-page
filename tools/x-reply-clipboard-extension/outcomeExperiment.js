(function (root) {
  "use strict";
  const ID = "reply-specific-point-v1";
  async function hash(text) {
    const bytes = await root.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  // Stable randomization unit: one account replying to one target, including retries and other devices.
  async function assign({ account, target, market, facts, now = Date.now() }) {
    account = String(account || "").toLowerCase();
    if (!/^[a-z0-9_]{1,15}$/.test(account) || !/^\d{5,25}$/.test(target || "")) return null;
    if (!facts?.ok || facts.account !== account || facts.unavailable || !facts.baseline?.ready
      || facts.experiment?.status !== "eligible" || now - facts.asOf > 3600000 || facts.asOf > now + 300000) return null;
    const digest = await hash(`${ID}:b9a5c7:${account}:${target}`);
    return { experimentId: ID, variant: parseInt(digest.slice(0, 2), 16) < 128 ? "A" : "B", market: market === "en" ? "en" : "zh" };
  }
  function instruction(assignment) {
    if (assignment?.variant !== "B") return "";
    return assignment.market === "en"
      ? "Respond to one specific detail in the original post. Add only a grounded observation; do not invent facts or force a question."
      : "只围绕原帖的一个具体细节回应，补充有依据的观察；不编造事实，不刻意反问。";
  }
  const api = { ID, hash, assign, instruction };
  root.XrcOutcomeExperiment = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
