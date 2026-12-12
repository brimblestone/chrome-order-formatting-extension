# Chemical Order Formatter

A Chrome extension that turns a vendor product page into a reviewed, consistently formatted chemical order and posts it to a Slack channel under your own name.

It reads the chemical name, CAS number, pack sizes, and USD prices from the page where it can. You check every field, add anything missing, and click **Send to Slack**. A "Message sent" confirmation appears when Slack accepts the order.

Example message:

```
Please order Acetonitrile | 2 × 25g | 75-05-8 | $100 | for Room 123 | https://vendor.example/product
```

The price is pack price × number of packs, before tax and shipping.

## Contents

1. [What you need](#1-what-you-need)
2. [Install the extension](#2-install-the-extension)
3. [Set up Slack (one time)](#3-set-up-slack-one-time)
4. [Connect the extension to Slack](#4-connect-the-extension-to-slack)
5. [Place an order](#5-place-an-order)
6. [Update the extension](#6-update-the-extension)
7. [Disconnect or remove](#7-disconnect-or-remove)
8. [Troubleshooting](#8-troubleshooting)
9. [Privacy and security](#9-privacy-and-security)
10. [Sharing with a team](#10-sharing-with-a-team)
11. [For developers](#11-for-developers)

## 1. What you need

- Google Chrome (or another Chromium browser that supports Manifest V3 extensions).
- A Slack account in the workspace where orders are posted, and membership of the ordering channel.
- Permission to create or install a Slack app in that workspace. If your workspace restricts apps, ask a Slack admin to approve it.
- A copy of this folder. Download it from GitHub with **Code → Download ZIP** and unzip it, or run `git clone https://github.com/brimblestone/chrome-order-formatting-extension.git`.

Keep the folder somewhere permanent. Chrome runs the extension directly from it, so moving or deleting it breaks the extension.

## 2. Install the extension

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top-right switch).
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Click the puzzle-piece icon in the toolbar and pin **Chemical Order Formatter** so it is always visible.

Chrome internal pages (such as `chrome://` pages) cannot be read by any extension.

## 3. Set up Slack (one time)

Each person or team needs a Slack app that this extension signs in through. No client secret is stored in the extension.

1. Go to <https://api.slack.com/apps> and click **Create New App → From scratch**. Name it (for example "Order Formatter") and pick your workspace.
2. Open the extension popup and expand **Slack connection**. Copy the **OAuth redirect URL** it shows. It looks like `https://<extension-id>.chromiumapp.org/slack`.
3. In the Slack app, open **OAuth & Permissions**:
   - Under **Redirect URLs**, click **Add New Redirect URL**, paste the URL, click **Add**, then **Save URLs**.
   - Under **Scopes → User Token Scopes**, click **Add an OAuth Scope** and add `chat:write`. Use the *User* token scopes, not Bot token scopes.
4. Open **Basic Information** and copy the **Client ID** (two numbers separated by a dot, like `1234567890.1234567890`). You do not need the Client Secret.
5. Find your ordering channel's ID. In Slack, open the channel, click its name at the top, and scroll to the bottom of the **About** tab. The ID starts with `C` (or `G` for some private channels), for example `C0123456789`. This is not the channel name.
6. Make sure you have joined that channel. Posts fail if you are not a member.

Note: the redirect URL depends on the extension's ID, which depends on where the unpacked folder is installed. If you move the folder or install on another computer, the URL changes and must be added to the Slack app again.

## 4. Connect the extension to Slack

1. In the popup, expand **Slack connection**.
2. Paste the **Slack client ID** and the **Channel ID**.
3. Click **Save settings**, then **Connect Slack**.
4. A Slack window opens. Review the request and click **Allow**. The status bar says "Slack connected" and the badge changes to **Connected**.

The app can only post as you, only with the `chat:write` permission.

## 5. Place an order

1. Open a vendor product page and click the extension icon.
2. Check the detected **Chemical name** and **CAS number**. Fix them if they are blank or wrong.
3. If the page offers pack sizes, pick one from **Choose a displayed pack and price**. Otherwise enter the **Pack size** and choose a **Unit**. The extension remembers your last unit.
4. Set **Number of packs** and **Price per pack** (USD, before tax). Enter the price yourself if it was not detected.
5. Enter your **Location** (room or bench). This is remembered for next time.
6. Check the **Product link** and the **Message preview**.
7. Click **Send to Slack**. When the green "Message sent" card appears, the order is in Slack. Click **Done** or press Esc to close it.

Some sites, notably Ambeed, hide their prices from extensions (the price is drawn in a scrambled font). The extension still offers the pack sizes, then asks you to copy the price from the page into **Price per pack**.

Always verify the name, CAS, pack, price, and link before sending. Layouts and regional prices vary by vendor, and the reader is deliberately conservative, so it leaves a field blank rather than guess. Supported vendors and parsing rules are listed in [VENDOR-RULES.md](VENDOR-RULES.md).

Sending the exact same order twice in a row is blocked. Change a field, such as the quantity, if you really mean to send another.

## 6. Update the extension

Chrome does not update unpacked extensions automatically, so each person updates their own copy when a new version is released. Check the version number on the extension's card in `chrome://extensions` against the latest `version` in [manifest.json](manifest.json) on GitHub.

**If you installed with `git clone`:**

1. Open a terminal in the extension folder and run `git pull`.
2. Open `chrome://extensions` and click the circular **Reload** arrow on the extension's card.

**If you downloaded a ZIP:**

1. On GitHub, choose **Code → Download ZIP** and unzip it.
2. Copy the new files over the old folder, keeping the same folder location. If the folder path changes, the extension ID and redirect URL change too (see [Set up Slack](#3-set-up-slack-one-time)).
3. Click **Reload** on the extension's card in `chrome://extensions`.

If Chrome asks you to approve new permissions, accept them. If the extension appears disabled, switch it back on. Your Slack connection and settings are kept. Maintainers: bump `version` in `manifest.json` with each change so people can tell whether they are current.

## 7. Disconnect or remove

- **Disconnect:** expand **Slack connection** and click **Disconnect**. This asks Slack to revoke the token and deletes it from Chrome. If Slack cannot confirm the revocation, the extension says so. You can then remove the app's access in Slack under **Apps**.
- **Remove:** click **Remove** on the extension's card in `chrome://extensions`.

## 8. Troubleshooting

| Message or symptom | What to do |
| --- | --- |
| "Slack client ID should look like 1234567890.1234567890." | Copy the Client ID from the Slack app's **Basic Information** page. |
| "Channel ID should look like C0123456789" | Use the channel's ID, not its name. See step 5 in [Set up Slack](#3-set-up-slack-one-time). |
| Slack shows `redirect_uri did not match` or a similar error during sign-in | The redirect URL in the Slack app must exactly match the one in the popup. Re-copy it and save the URLs in Slack. Remember it changes if the folder or computer changes. |
| "Slack sign-in was cancelled." | You closed the Slack window or clicked Cancel. Click **Connect Slack** again. |
| "You are not a member of that channel." | Join the channel in Slack, then send again. |
| "Slack could not find that channel ID." | Check the ID. For private channels, make sure you are a member. |
| "Slack no longer accepts this connection." | The token was revoked or expired. Open **Slack connection** and click **Connect Slack** again. |
| "The Slack app is missing the chat:write user scope." | Add `chat:write` under **User Token Scopes**, then disconnect and reconnect. |
| "Slack is rate limiting requests." | Wait a minute and try again. |
| "This page could not be read. Enter the details manually." | The page is a Chrome internal page, still loading, or not readable. Fill the fields yourself. |
| Pack sizes or prices appear a few seconds late, or not at all | Sigma-Aldrich and Strem load prices after the page opens. The popup re-checks for about 12 seconds; click **Re-read page** after the page finishes loading (scrolling can help). Some vendors, such as BLD Pharm, hide prices until you sign in, and Cloudflare-protected sites (AA Blocks, AK Scientific) may not show a page at all until the browser check passes. |
| Fields are blank or no pack list appears | The vendor or page layout is not supported, or the page is a search results page. Fill the fields yourself. |
| "This exact order was already sent." | Change a field if you want to send another order. |
| Extension missing after moving the folder | Chrome lost the folder. Load it again under **Load unpacked**, and add the new redirect URL to the Slack app. |

## 9. Privacy and security

- The extension reads the active tab only when you open it, and only runs on the page you are viewing.
- It talks to `https://slack.com/api/` and nothing else. There is no analytics or other server.
- Your Slack token and settings are stored in Chrome's local extension storage on your computer. They are not encrypted, so anyone with access to your Chrome profile could read them. Disconnect before handing a shared computer to someone else.
- Text posted to Slack has `&`, `<`, and `>` escaped, so page content cannot trigger `@channel` mentions or disguised links.
- Only `http://` and `https://` product links without embedded credentials are accepted.
- The product link is sent as shown, including any query string. Remove tracking or session parameters before sending if they are sensitive.
- No client secret is included or needed. Sign-in uses Slack OAuth with PKCE.

## 10. Sharing with a team

- Each person should create their own Slack app (steps above), or the team can share one app. In both cases every installation's redirect URL must be added to that app.
- For one redirect URL shared by everyone, add a stable public `key` to `manifest.json` as described at <https://developer.chrome.com/docs/extensions/reference/manifest/key>. All installations then get the same extension ID.
- To let people in other workspaces use a shared app you must configure Slack app distribution and meet any admin approval requirements.
- Wider distribution, such as the Chrome Web Store, is a separate publishing process.

## 11. For developers

- Run the checks with `node --test tests/*.test.cjs` from the project folder. No build step or packages are needed.
- Layout: [popup.html](popup.html) and [style.css](style.css) are the UI, [popup.js](popup.js) holds page reading, form logic, and Slack calls, and [manifest.json](manifest.json) declares permissions.
- See [HANDOFF.md](HANDOFF.md) for behavior to preserve, [VENDOR-RULES.md](VENDOR-RULES.md) for parsing rules, and [VENDOR-RESEARCH.md](VENDOR-RESEARCH.md) for research notes.
- Status: the Slack flow is covered by mocked tests. Verify sign-in, a real post, and disconnect against your own Slack app and a test channel before relying on it.
