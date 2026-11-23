# Chemical Order Formatter

This early version reads the product name and CAS number from the active page when available. On supported vendor pages it may offer a list of pack sizes and USD prices; choose one or enter them yourself. Some sites show prices in a form the extension cannot read, or list more than one possible price; enter those prices manually. Review every field. The preview uses the agreed Slack format. Price is multiplied by the number of packs; tax and shipping are excluded.

## Install

1. Open `chrome://extensions`, enable Developer mode, and choose **Load unpacked**.
2. Select this folder. Pin the extension, open a product page, and click its icon.

## Connect Slack

1. Create a Slack app at https://api.slack.com/apps and enable PKCE. Add the **user** token scope `chat:write`.
2. Open the extension's Slack connection section and copy the OAuth redirect URL into the Slack app's OAuth redirect URLs. Save the app's client ID in the extension.
3. Enter the ID of your ordering channel (in Slack, open the channel's details; the ID starts with `C`), save settings, and click Connect Slack. Authorize your own account.
4. For other workspaces, configure Slack app distribution and meet any workspace administrator approval requirements.

An unpacked extension's ID can depend on its folder path, so each installation may need its own registered redirect URL. For distribution with one redirect, provide a stable public manifest key as described at https://developer.chrome.com/docs/extensions/reference/manifest/key. This implementation has not yet been verified with a real Slack app or live message. No token or client secret is included. Tokens are stored locally in Chrome; Disconnect asks Slack to revoke the token and removes local credentials. Text sent to Slack has `&`, `<` and `>` escaped so page content cannot trigger channel-wide mentions or disguised links.

The product extractor is intentionally conservative: product page layouts and region-specific prices vary. Always verify name, CAS, pack, price, and link before sending. If the page cannot be read, enter all details manually. Chrome internal pages cannot be read.

See [vendor rules](VENDOR-RULES.md) and [Slack order research](VENDOR-RESEARCH.md) for the sites covered, the examples, and the current verification limits. Run the focused checks with `node --test tests/*.test.cjs`.
