# Transaction Logger

Logs your bank and wallet transactions into a Google Sheet, so you can see where your money goes. Every night a Google Apps Script reads the transaction alert emails in your Gmail and adds one row per transaction: money going out to a Spending tab, money coming in to an Income tab. A Monthly spending tab adds it up.

[![A 30-second demo: an alert email becomes a row in the Spending tab, and a transfer between your own accounts is greyed out](docs/demo.jpg)](docs/demo.mp4)

The 30-second demo above uses made-up emails and amounts.

It reads the alerts of three Nepali providers:

| Account | What it reads |
| --- | --- |
| Nabil Bank | Debit and credit alerts |
| eSewa | Payments, loads from a bank, transfers, and withdrawals to a bank |
| NIMB, and NIBL before its 2023 merger | Debit and credit alerts, for NPR and USD accounts |

Other banks need a parser. See [Adding a bank](#adding-a-bank).

## What it fills in

| Tab | What's in it |
| --- | --- |
| Monthly spending | One row per month, with each account's spending and a total |
| Spending | Every transaction where money went out, newest first |
| Income | Every transaction where money came in, newest first |
| Raw emails | A copy of every alert email, and whether it was parsed |

Each Spending and Income row has the date, amount, account, counterparty, type, the bank's own remarks, and the email's ID. Money moving between your own accounts, such as a load from your bank into your eSewa wallet, is marked `TRANSFER` and left out of Monthly spending. Everything else is a `PAYMENT`. [ARCHITECTURE.md](ARCHITECTURE.md) describes every column.

## Privacy

- Everything runs inside your own Google account: the script, your Gmail and the sheet. There is no server, and the script sends nothing outside Google.
- The script needs full access to your Gmail, because Apps Script asks for that whenever a script uses Gmail. It only searches and reads alerts from the senders it knows.
- Your wallet numbers, account numbers and name go in `src/Env.js`. Git ignores that file, so they never reach the repo.
- The Raw emails tab keeps your full alert emails, with account numbers and balances. Don't share the sheet, and redact real email text before pasting it into an issue.
- The script trusts any email from a known sender address, including ones in Spam and Trash. A forged alert can add a row, so check anything odd against your bank.

## Setup

You need Node.js, and the Google account whose Gmail gets your bank alerts. Use that account for every step.

1. Clone the repo and install clasp, Google's command line tool for Apps Script:
   ```sh
   git clone https://github.com/surajbarailee/Transaction-Logger.git
   cd Transaction-Logger
   npm install
   ```
2. Turn on the Apps Script API at https://script.google.com/home/usersettings, then sign clasp in:
   ```sh
   npx clasp login
   ```
3. Create a Google Sheet at https://sheets.new. Open **Extensions → Apps Script**, then **Project Settings**, and copy the **Script ID**.
4. Create `.clasp.json` in the repo folder with that ID:
   ```json
   { "scriptId": "<script id>", "rootDir": "src" }
   ```
5. Copy `Env.example.js` to `src/Env.js` and put in your own values. They mark transfers between your own accounts:
   - `OWN_WALLETS`: your eSewa wallet numbers
   - `OWN_ACCOUNTS`: your bank account numbers
   - `OWN_NAME`: your name, as your bank writes it

   Every run fails while this file is missing.
6. Upload the code:
   ```sh
   npx clasp push -f
   ```
   `-f` replaces the project's manifest, `appsscript.json`, without asking. It sets the time zone to `Asia/Kathmandu`, the time the banks write.
7. Open the script editor with `npm run open`. Open `Code.gs`, pick `installTriggers` in the function list next to **Run**, and click **Run**. Google warns that it hasn't verified the app, because you are its developer: click **Advanced**, go on to your project, and allow everything it asks for. This sets up the nightly and monthly runs.
8. Pick `firstTimeRun` and click **Run**. It reads up to 10 years of mail, about 5 minutes at a time. Run it again until the log says `Finished`.

## Using it

After setup it runs itself, in Kathmandu time:

- every night between 01:00 and 02:00, over the last 7 days
- on the 1st of each month between 03:00 and 04:00, over the last 31 days

Each run skips emails it has already read, so overlaps and repeats are safe.

To run something by hand, pick it in the script editor and click **Run**:

| Function | When to run it |
| --- | --- |
| `firstTimeRun` | After setup, and after adding a sender. Repeat until the log says `Finished`. |
| `reparseSavedEmails` | After a parser learns a new format. It re-reads the saved emails and adds the transactions the tabs are missing. |
| `reparseTabs` | After a parser changes how it labels transactions. It relabels the existing rows in place. |
| `installTriggers` | During setup. It replaces every trigger in the project. |

Each run's log is on the editor's **Executions** page.

You can add your own columns to Spending and Income, such as a category, to the right of Email ID. The script resets each tab's formatting, so use a filter view rather than conditional formatting. Don't edit Monthly spending: the script rebuilds it.

## Adding a bank

1. Add the bank's sender address to `TRANSACTION_SENDERS` in `src/Code.js`, push with `npm run push`, and run `firstTimeRun`. Its emails land in Raw emails as `No parser yet`.
2. Write a parser in a new file in `src/`, against the texts in Raw emails. A parser is a class whose `parse(text, receivedAt)` returns `{date, account, counterparty, direction, amount, type, remarks}`, or `null` when the email isn't a transaction. `direction` is `OUT` or `IN`. `type` is `TRANSFER` for money moving between your own accounts, which the `Owner` passed to its constructor tells apart, and `PAYMENT` otherwise. `src/EsewaParser.js` is a good one to copy, and `src/ParserText.js` has the shared helpers.
3. Map the sender's domain to the parser in `parsersByDomain()` in `src/Code.js`. To show the account in Monthly spending, add it to `SUMMARY_ACCOUNTS` in `src/SpendingSummary.js`.
4. Push and run `reparseSavedEmails`. It parses the saved emails without reading Gmail again.

All files in `src/` share one global scope, so give a new file's top-level names a prefix of their own, as `ESEWA_` does in `src/EsewaParser.js`. [ARCHITECTURE.md](ARCHITECTURE.md) explains how the pieces fit, and [CLAUDE.md](CLAUDE.md) lists the conventions and Apps Script gotchas.

## Development

- `npm run push` uploads `src/`, and `npm run watch` uploads on every save.
- There is no build step and no tests. The npm packages are clasp and the Apps Script types for editor hints.
- `npm run logs` needs the script linked to a Google Cloud project. Without one, use the Executions page.

## License

[MIT](LICENSE)
