# Transaction Logger — Architecture

As of 2026-11-13.

## Purpose

Transaction Logger shows where your money goes. It logs your bank and wallet transactions in a Google Sheet, which you can download as Excel. Every night it reads your Gmail, keeps the transaction alerts, and adds one row per transaction.

Nabil alerts now go all the way to the sheet. eSewa and Khalti aren't connected yet.

## Overview

```text
Daily trigger               01:00–02:00 Kathmandu, set up once by installTrigger()
    │
    ▼
run()  src/Code.js          window: last 7 days · senders: TRANSACTION_SENDERS
    │  messagesBetween(start, end)
    ▼
GmailMessageReader  ◄── search ──►  Gmail
    │  messages, oldest first
    ▼
skip already logged  ◄── Email IDs ──  Transactions tab
    │  unlogged messages
    ▼
NabilAlertParser            email → date, amount, in/out, counterparty, type, balance
    │  transactions
    ▼
TransactionSheet  ── append ──►  Transactions tab (Google Sheet)
```

All of this runs inside one Apps Script project bound to the Google Sheet.

## The nightly run

1. The trigger fires once a day between 01:00 and 02:00 Kathmandu time and calls `run()`.
2. `run()` sets the window from 7 days ago (`LOOKBACK_MS`) up to now.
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
7. `run()` reads the Email ID column and drops every message that is already in the sheet.
8. `NabilAlertParser` reads each remaining email. If an email isn't a transaction alert, its date and subject go to the log and it is skipped.
9. `TransactionSheet` appends one row per transaction, oldest first, and `run()` logs how many rows it added.

Each run looks back 7 days and skips anything already logged:
- **Missed nights fix themselves.** Up to six missed or failed nights in a row are covered by the next run.
- **Running it by hand is safe.** It never adds a transaction twice.
- **Parser fixes catch up.** An alert the parser can't read is retried every night for 7 days, so a fix made within that week still logs it.

## Sheet columns

The tab is called `Transactions`. `TransactionSheet` creates it with these headers the first time it runs.

| Column | Example | Notes |
| --- | --- | --- |
| Date | 2026-11-10 14:13 | When the bank says it happened, in Kathmandu time |
| Account | Nabil | Which bank or wallet |
| To / From | SAMPLE STORE PVT LTD | The merchant or wallet. When the remarks aren't recognised, the first 60 characters of them. |
| Direction | OUT | `IN` or `OUT` |
| Amount | 6,720.00 | Always positive. Direction says which way the money went. |
| Type | PAYMENT | `TRANSFER` for loads into your own eSewa wallets (`OWN_WALLETS`). Everything else is `PAYMENT`. |
| Balance | 45,995.00 | The account balance after the transaction |
| Remarks | MPAY FPQR,000000001Us4,SAMPLE STORE PVT LTD | The bank's raw text |
| Email ID | 18c2f… | The Gmail message ID, stored as text. It is the record of what has been logged. |

You can add your own columns, such as Category, but only to the right of Email ID. The code finds the Email ID column by its position.

## Runtime and deployment

The code runs as a Google Apps Script project bound to the Google Sheet, so there is no server to host. You edit `src/` locally and upload it with clasp.

| Constraint | Value | What it means here |
| --- | --- | --- |
| Runtime | Apps Script V8 | Modern JavaScript. The npm packages are dev tools only. |
| Scope | One global scope for every file in `src/` | There is no `import`. Each top-level name must be unique across files. |
| Execution time | About 6 minutes per run | Plenty for a week of alerts |
| Time zone | `Asia/Kathmandu`, set in `appsscript.json` | The trigger hour and the parsed dates are in Kathmandu time. |
| Trigger timing | `atHour(1)`: some time between 01:00 and 02:00 | The 7-day window covers any drift. |
| Gmail search | Matches threads, not messages | Messages are filtered after the search. |

To deploy and run it:

1. Run `npm run push` to upload `src/`. If `appsscript.json` changed, use `npx clasp push -f` instead, because a plain push waits for a confirmation.
2. In the script editor (`npm run open`), run `run()` once by hand and click Allow. Writing to the sheet needs a permission the nightly trigger can't ask for, so every night fails until you grant it.
3. Run `installTrigger()` once. If Triggers still lists the old `sync` trigger from the first version, delete it, because that function no longer exists.
4. Check each run and its `Logger.log` output under Executions. `clasp run` and `clasp logs` need a linked Google Cloud project, and none is set up.

## Decisions

| Decision | Choice | Status |
| --- | --- | --- |
| Missed or late nights | Read the last 7 days each night, skip Email IDs already logged | Done |
| Sheet columns | The nine above, in that order | Done |
| Run time | 01:00–02:00 (`DAILY_RUN_HOUR = 1`). Set it to `0` for about midnight. | Open |
| More senders | eSewa and Khalti each need an alert address, a parser, and routing in `run()`. Today every message goes to the Nabil parser. | Open |

## History

This is the second version. The first was a working Nabil-only logger, deleted on 2026-09-02 to start a cleaner rewrite. It used the same columns. Its files can still be read from git. For example, `git show b431658:src/NabilEmailExtractor.js` shows the alert format and sample emails.

| Date | Commit | Change |
| --- | --- | --- |
| 2026-11-13 | uncommitted | Added the parser, the sheet writer, and the 7-day window that skips logged emails |
| 2026-11-07 | `139c028`, `0c96fc7` | Added the architecture doc and CLAUDE.md |
| 2026-11-07 | `2c36b1d` | Added `GmailMessageReader`. `run()` now reads the last 24 hours of alerts. |
| 2026-09-02 | `b797848` | Added the daily trigger and a stub `run()` |
| 2026-09-02 | `d72cf06` | Renamed the project from nabil-txn-logger to transaction-logger |
| 2026-09-02 | `566f6e1`, `895d643` | Deleted the first version's code, README and CLAUDE.md |
| 2026-08-25 | `b431658` | First version complete: Nabil parser, `Transactions` tab, dedupe on message ID, backfill, audit |
| 2026-08-25 | `7395b92` | First version started |
