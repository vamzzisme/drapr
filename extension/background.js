/** Drapr MV3 service worker: keeps the popup's content-script access reliable. */
const DEFAULTS = { apiBase: "https://drapr.lovable.app", token: "" };

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(DEFAULTS);
  await chrome.storage.local.set({ ...DEFAULTS, ...stored });
});

/**
 * Asks the tab for product data. Nothing runs on pages until you open the
 * popup: clicking the toolbar icon grants activeTab for that one tab, and the
 * detector is injected then.
 */
async function extract(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: "DRAPR_EXTRACT" });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return chrome.tabs.sendMessage(tabId, { type: "DRAPR_EXTRACT" });
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "DRAPR_SCAN_TAB") return undefined;
  extract(message.tabId)
    .then(sendResponse)
    .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));
  return true;
});
