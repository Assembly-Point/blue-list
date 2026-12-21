# Submitting Blue List to the Claude and ChatGPT directories

Texts and test cases live in [listing.json](listing.json). Server: `https://bluelist.io/app/api/v1/mcp` (OAuth, dynamic registration). Icon: `assets/icon.svg` (`tmp/bluelist-icon-512.png` for a PNG).

## 1. Reviewer account (both)

Create a dedicated Google account, with **no two-step verification**, sign in once at https://bluelist.io/app/ and add:

| Task | List | Due | Note |
|---|---|---|---|
| Prepare the quarterly report | first list | next week | description: two or three lines |
| Buy printer paper | first list | tomorrow | |
| Plan the team lunch | second list | in two weeks | |

Run the 5 positive test cases against it before submitting, and reset the tasks afterwards. Never put its password in this repository.

Risk: Google may ask a reviewer to confirm a new device, and OpenAI rejects accounts that need a code.

## 2. Claude

At https://claude.ai/directory/manage (paid plan) choose **MCP connector**:

| Field | listing.json |
|---|---|
| Server URL | `mcp.url` |
| Name, one-liner, description | `displayName`, `oneLiner`, `longDescription` |
| Category, use cases | `category`, `useCases` (reads and writes) |
| Documentation, privacy, support | `documentationURL`, `privacyPolicyURL`, `supportURL` |
| Company website | `websiteURL` |
| Slug (permanent) | `name` |
| Authentication | OAuth, dynamic client registration |

No screenshots: they are only for connectors that draw their own interface. Before the Test step, add the connector as a custom connector and call all five tools once.

## 3. ChatGPT

1. Verify your identity on https://platform.openai.com (it gives the developer name shown).
2. Record a short demo in ChatGPT (connect, sign in, the 5 positive cases), on web and phone, and host it at a link reviewers can open.
3. Build the ZIP:

   ```powershell
   cd "C:\Users\demersa\Documents\GitHub\blue-list"; node scripts/build-plugin.js --video "https://your-video-link"
   ```

4. Upload `tmp\bluelist-plugin.zip` at https://platform.openai.com/plugins.
5. Domain check: copy the token shown, then run this and paste it when asked (no deploy needed):

   ```powershell
   cd "C:\Users\demersa\Documents\GitHub\blue-list"; npx wrangler secret put OPENAI_APPS_CHALLENGE
   ```

6. In Review details, enter the reviewer account and these instructions: "Sign in with Google using the account above, then click Autoriser (Allow). The approval page is in French." Choose the countries, then submit.

## Not verified

The ZIP layout follows OpenAI's documentation but has not been uploaded yet: fix what its validator reports. The privacy page now mentions connected AI apps; read that paragraph before submitting.
