# Chemical Order Formatter handoff

**Snapshot:** November 23, 2026 · **Version:** 1.0.0 · **Platform:** Chrome Manifest V3

The extension turns the active vendor product page into a reviewable Slack order. It fills in the chemical name and CAS number when it can identify them, offers vendor pack sizes and USD prices where supported, and lets the user enter missing details. The user reviews the order and clicks **Send to Slack**. The preview calculates pack count × price per pack, before tax and shipping.

## Run locally

1. Open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`. For an existing installation, use **Reload** on its extension card after editing files.
2. Pin the extension and open it on a vendor product page. Check the yellow popup and order-sheet icon, then compare the detected name, CAS number, pack, and price with the page. Check manual entry on a page the extension cannot read.
3. Run `node --test tests/*.test.cjs` from the project folder. No build or package installation is required. All **39 tests passed** at handoff.

## Where to make changes

| File | Responsibility |
| --- | --- |
| [popup.html](popup.html), [style.css](style.css) | Yellow popup, order form, message preview, and Slack settings. |
| [popup.js](popup.js) | `readPage()` runs in the active tab. The rest handles the popup, preview, local preferences, and Slack connection and posting. |
| [manifest.json](manifest.json), [icons/](icons/) | Version, permissions, popup registration, and icons for the extension listing and pinned toolbar. |
| [tests/extractor.test.cjs](tests/extractor.test.cjs), [tests/popup.test.cjs](tests/popup.test.cjs) | Vendor extraction fixtures and mocked popup flows, including unit memory, Slack text escaping, and token revocation. |
| [VENDOR-RULES.md](VENDOR-RULES.md), [VENDOR-RESEARCH.md](VENDOR-RESEARCH.md) | Vendor coverage, parsing rules, examples, and verification history. |
| [README.md](README.md) | Installation and Slack app setup. |

## Behavior to preserve

- Pack size and unit are separate fields. The popup remembers the last selected unit (including a custom value) in Chrome local storage. The next order opens with that unit selected and a blank pack size. Choosing a recognized vendor pack fills its size and unit and updates the preview.
- Keep extraction conservative. Leave uncertain CAS numbers and ambiguous prices for manual review. Retain the active product URL so the link can identify the selected variant.
- Slack posting uses the connected user's OAuth token and the configured channel ID. It accepts HTTP(S) product links and escapes Slack control characters in the outgoing message. **Disconnect** attempts revocation and clears local credentials even if Slack does not confirm revocation.

## Open checks

- **Live Slack setup and delivery.** The tests mock Slack calls. Follow the README to configure the client ID, `chat:write` user scope, and the redirect URL shown in the popup. The redirect URL can change with the unpacked extension ID. With authorization, verify connection, delivery to a test channel, and disconnect before relying on the extension for live orders.
- **Chrome visual check.** The previous local popup preview was blocked. Confirm the popup layout, keyboard navigation, and pinned icon in Chrome after reloading the extension.
- **Pack strings with an unfamiliar unit.** The current vendor selection handler splits `kg`, `g`, `mg`, `mL`, and `L`. If vendor extraction is expanded to return additional units, update the handler and add a regression case so the fallback cannot append a remembered unit to an already complete size.

This workspace is an unpacked extension folder tracked in Git, with a private GitHub repository at https://github.com/brimblestone/chrome-order-formatting-extension.
