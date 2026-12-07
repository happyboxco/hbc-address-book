# Happy Box Co. Address Book: setup (about 15 minutes, once)

There are two parts:

1. **The cloud database**: a Google Sheet with a small script. It's free and lives in your Google account.
2. **The app page**: these files, uploaded to your GitHub website.

---

## Part 1: Cloud database (Google Sheet + Apps Script)

1. Sign in to the **business Google account**, open <https://sheets.new> and name the sheet **HBC Address Book**.
2. Menu **Extensions → Apps Script**. Delete everything in `Code.gs`, paste in the whole of [backend/Code.gs](backend/Code.gs), then press **Save** (💾).
3. Set the passcode: click the **gear (Project Settings)** on the left, scroll to **Script properties**, and click **Add script property**:
   - Property: `APP_PIN`
   - Value: the passcode your staff will type, for example a 6-digit number. Don't share it with delivery people.
   - Click **Save script properties**.
4. Go back to the **Editor** (`< >` icon). In the function dropdown at the top, choose **setup** and click **Run**. Google asks for permission: **Review permissions →** choose your account → **Advanced → Go to (unsafe) → Allow**. Google shows this warning because you wrote the script yourself.
   This creates the **Customers** and **Log** tabs in the sheet.
5. Click **Deploy → New deployment**. Click the gear next to "Select type" and choose **Web app**, then set:
   - Execute as: **Me**
   - Who has access: **Anyone** (the passcode still protects the data)
   - Click **Deploy** and copy the **Web app URL** (it starts with `https://script.google.com/macros/s/…/exec`).

> **If you change Code.gs later:** use **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. This keeps the same URL.

## Part 2: The app page on GitHub

The app files are in the repository <https://github.com/happyboxco/hbc-address-book>.

1. **Turn on GitHub Pages (once):** in the repository, open **Settings → Pages**. Under *Build and deployment*, set Source to **Deploy from a branch**, Branch to **main**, and folder to **/ (root)**, then click **Save**.
   After a minute or two, the app is live at **<https://address.happyboxco.in/>** (also reachable at <https://happyboxco.github.io/hbc-address-book/>, which redirects there).
2. **Add your server link (recommended):** on GitHub, open `index.html` and click the ✏️ pencil to edit. Near the bottom, find this line:
   ```js
   const API_URL = '';
   ```
   Paste your Web app URL between the quotes, then click **Commit changes**.
   (If you skip this step, the app asks for the URL the first time each phone opens it.)
   The `backend` folder in the repository is only a reference copy of the script. It holds no passcode and no customer data.

### Put it on the phone's home screen (recommended)
- **Android (Chrome):** ⋮ menu → **Add to Home screen / Install app**. Once installed, you can also send a location from Google Maps straight into the app: in Google Maps, tap **Share → HBC Addresses**, then tap the customer and **Save**.
- **iPhone (Safari):** Share button → **Add to Home Screen**.

---

## Daily use

| To… | Do this |
|---|---|
| Find a customer | Type part of the name, mobile number, flat number, building or area, e.g. `palm 102`, `45567`, `harmone`. |
| Send the address to the delivery person | Tap the customer → **Send on WhatsApp** → pick the chat → Send. They tap the Maps link and it opens in Google Maps. |
| Send to the same person every time | Menu → **Delivery people** → add their name and WhatsApp number. Then tap their name above the green button, and the card goes straight to their chat. |
| Send a picture of the card | **Share card image** (it includes a QR code for the map) or **Download card**. |
| Add or fix a map location | Tap the customer → **Google Maps location**. Either: **Find address in Google Maps** → drop a pin → Share → Copy link → back in the app tap **Paste** → **Save**. Or, when you're at the customer's door, tap **I'm here now** → **Save**. |
| Hide a customer who stopped ordering | Tap the customer → **Hide customer**. |
| Unhide | Tap the **Hidden** filter at the top → tap the customer → **Unhide customer**. |
| Update from the accounting software | Export *List of Accounts* to Excel as usual → in the app, Menu → **Upload updated Excel** → choose the file → check the preview → **Update cloud**. This works from a phone or desktop browser. |

**What an upload changes:** customers are matched by **Name**. New names are added. For existing names, Mobile, Address 1–4 and Tel. are updated to match the Excel. Saved Maps links and Hidden status are kept. Nobody is deleted: a customer missing from the new file gets a **Not in latest Excel** tag, so you can decide whether to hide them.
*If you rename a customer in the accounting software, the app sees it as a new customer. Copy the Maps link across and hide the old entry.*

**Where the data is:** the Google Sheet (tab *Customers*). The tab *Log* records every upload, map change, hide and unhide with the time. You can open the sheet any time to view or back it up, but please make changes through the app.

**Security:** the page itself is public on GitHub, but it holds no customer data. Data loads only after the correct passcode is entered. After 10 wrong passcodes, the server stops accepting attempts for 15 minutes. To change the passcode, edit `APP_PIN` in Script properties; every phone is then asked for the new one. **Lock this phone** in the menu forgets the passcode and the saved list on that phone.
