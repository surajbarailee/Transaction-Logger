# Transaction Logger — Architecture

As of 2026-11-07.

## Purpose

Transaction Logger shows where your money goes. It logs your bank and wallet transactions in a Google Sheet, which you can download as Excel. Every night it should read the day's Gmail, keep the transaction alerts, and add one row per transaction.

So far only the reading works. Each run finds the last 24 hours of Nabil alert emails and logs how many it found. Nothing is parsed or written to the sheet yet.

## Overview

```text
Daily trigger               01:00–02:00 Kathmandu, set up once by installTrigger()
    │
    ▼
run()  src/Code.js          window: last 24 h · senders: TRANSACTION_SENDERS
    │  messagesBetween(start, end)
    ▼
GmailMessageReader  ◄── search ──►  Gmail
    │  messages, oldest first
    ▼
Parser        (not built)   email → date, amount, in/out, counterparty, balance
    │  transactions
    ▼
Sheet writer  (not built)   ── append ──►  Google Sheet
```

All of this runs inside one Apps Script project bound to the Google Sheet. The parser and the sheet writer are the next parts to build. The choices they need are listed under [Open decisions](#open-decisions).

## The nightly run

Each run reads one 24-hour window of Gmail that ends when the run starts.

1. The trigger fires once a day between 01:00 and 02:00 Kathmandu time and calls `run()`.
2. `run()` sets the window from 24 hours ago (`LOOKBACK_MS`) up to now.
3. `GmailMessageReader` runs one search that covers every sender in `TRANSACTION_SENDERS`, padded by a day on each side:
   - The query is `in:anywhere {from:txn-alert@nabilbank.com} after:<start − 1 day> before:<end + 1 day>`.
   - Times are in Unix seconds.
   - `in:anywhere` includes Spam and Trash.
4. It reads the results 100 threads at a time until a page comes back empty. Then it expands each thread into its messages.
5. It keeps a message only if both of these hold:
   - its own date is inside the window
   - its From address matches a listed sender. A sender entry is either a full address or a bare domain.

   Search matches whole threads, so this step removes messages from other people or from outside the window.
6. It drops duplicate message IDs and sorts the rest oldest first.
7. `run()` logs the count and stops. Parsing and the sheet write will go here.

## Runtime and deployment

The code runs as a Google Apps Script project bound to the Google Sheet, so there is no server to host. You edit `src/` locally and upload it with clasp.

| Constraint | Value | What it means here |
| --- | --- | --- |
| Runtime | Apps Script V8 | Modern JavaScript. The npm packages are dev tools only. |
| Scope | One global scope for every file in `src/` | There is no `import`. Each top-level name must be unique across files. |
| Execution time | About 6 minutes per run | Plenty for a day of mail. Importing a long history would need to resume across runs. |
| Time zone | `Asia/Kathmandu`, set in `appsscript.json` | The trigger hour is in Kathmandu time. |
| Trigger timing | `atHour(1)`: some time between 01:00 and 02:00 | Start times vary, so the edges of the window matter. |
| Gmail search | Matches threads, not messages | Messages are filtered after the search. |

To deploy and run it:

1. Run `npm run push` to upload `src/`. If `appsscript.json` changed, use `npx clasp push -f` instead, because a plain push waits for a confirmation.
2. In the script editor (`npm run open`), run `installTrigger()` once. If Triggers still lists the old `sync` trigger from the first version, delete it, because that function no longer exists.
3. Check each run and its `Logger.log` output under Executions. `clasp run` and `clasp logs` need a linked Google Cloud project, and none is set up.

## Open decisions

Five choices shape the parts that aren't built yet. The first version (see [History](#history)) made each of these choices, so it's a useful reference, not a rule.

| Decision | Options | What the first version did |
| --- | --- | --- |
| Run time | Keep 01:00–02:00, or set `DAILY_RUN_HOUR = 0` to run around midnight. | Ran at 01:00. |
| Late or failed runs | Keep the exact 24-hour window, where a late or failed run loses mail. Or read a wider window and skip emails already in the sheet. | Read the last 7 days every night and skipped Gmail message IDs already logged. |
| Parsing | One parser per sender format, all returning the same fields. | One regex for Nabil alerts. It returned date, account, counterparty, in/out, amount, type, balance and the raw remarks. |
| Sheet layout | Choose the tab name and columns. | A `Transactions` tab: Date, Account, To / From, Direction, Amount, Type, Balance, Remarks, Message ID. |
| More senders | Choose which eSewa and Khalti alert addresses to add, and whether loads into your own wallet count as transfers. | Nabil only. eSewa loads into your own wallet were marked as transfers, not spending. |

Still unknown: does the sheet still hold the first version's `Transactions` tab and rows, and should the new writer reuse them?

## History

This is the second version. The first was a working Nabil-only logger, deleted on 2026-09-02 to start a cleaner rewrite. Its files can still be read from git. For example, `git show b431658:src/NabilEmailExtractor.js` shows the alert format and sample emails.

| Date | Commit | Change |
| --- | --- | --- |
| 2026-09-02 | not committed | Added `GmailMessageReader`. `run()` now reads the last 24 hours of alerts. |
| 2026-09-02 | `b797848` | Added the daily trigger and a stub `run()`. |
| 2026-09-02 | `d72cf06` | Renamed the project from nabil-txn-logger to transaction-logger. |
| 2026-09-02 | `566f6e1`, `895d643` | Deleted the first version's code, README and CLAUDE.md. |
| 2026-08-25 | `b431658` | First version complete: Nabil parser, `Transactions` tab, dedupe on message ID, backfill, audit. |
| 2026-08-25 | `7395b92` | First version started. |
