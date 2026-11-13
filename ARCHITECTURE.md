# Transaction Logger — Architecture

As of 2026-11-13.

## Purpose

Transaction Logger shows where your money goes. It logs your bank and wallet transactions in a Google Sheet, which you can download as Excel. Every night it reads your Gmail, keeps the transaction alerts, and adds one row per transaction.

Nabil alerts now go all the way to the sheet, including up to 10 years of history. eSewa and Khalti aren't connected yet.

## Overview

```text
dailyRun()       trigger, daily 01:00–02:00          last 7 days
monthlyRun()     trigger, 1st of month 03:00–04:00   last 31 days
firstTimeRun()   by hand, until "Finished"           10 years, 30 days at a time
    │
    ▼
logTransactionsBetween(start, end)   src/Code.js   senders: TRANSACTION_SENDERS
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

All of this runs inside one Apps Script project bound to the Google Sheet. Trigger times are Kathmandu time.

## Runners

The editor's Run button can't pass arguments. So each runner is a no-argument wrapper that picks a time range and hands it to `logTransactionsBetween(start, end)`.

| Runner | Started by | Range | Why |
| --- | --- | --- | --- |
| `dailyRun()` | Trigger, every day 01:00–02:00 | Last 7 days | Normal logging. Up to six missed nights in a row fix themselves. |
| `monthlyRun()` | Trigger, 1st of each month 03:00–04:00 | Last 31 days | Catches anything a longer outage made the daily runs miss |
| `firstTimeRun()` | You, by hand | 10 years back, 30 days at a time | Imports your whole history |

Every runner skips emails already in the sheet, so any of them can be repeated without creating duplicates.

`firstTimeRun()` stops after about 5 minutes, because Apps Script ends any run at about 6. Before it stops, it saves how far back it got.
- **Log says "Reached …":** run it again and it carries on from that point.
- **Log says "Finished":** it clears its progress and sorts the tab by date. Running it again later re-reads the full 10 years and adds only what's missing, which is useful after a parser fix.

## How one range is logged

1. `GmailMessageReader` runs one search that covers every sender in `TRANSACTION_SENDERS`, padded by a day on each side:
   - The query is `in:anywhere {from:txn-alert@nabilbank.com} after:<start − 1 day> before:<end + 1 day>`.
   - Times are in Unix seconds.
   - `in:anywhere` includes Spam and Trash.
2. It reads the results 100 threads at a time until a page comes back empty. Then it expands each thread into its messages.
3. It keeps a message only if both of these hold:
   - its own date is inside the range
   - its From address matches a listed sender. A sender entry is either a full address or a bare domain.

   Search matches whole threads, so this step removes messages from other people or from outside the range.
4. It drops duplicate message IDs and sorts the rest oldest first.
5. `logTransactionsBetween` reads the Email ID column and drops every message that is already in the sheet.
6. `NabilAlertParser` reads each remaining email. If an email isn't a transaction alert, its date and subject go to the log and it is skipped. A later run over the same range tries it again.
7. `TransactionSheet` appends one row per transaction, oldest first, and the run logs how many rows it added.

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

You can add your own columns, such as Category, but only to the right of Email ID. The code finds the Email ID column by its position. When the sort runs, your extra columns move with their rows.

## Runtime and deployment

The code runs as a Google Apps Script project bound to the Google Sheet, so there is no server to host. You edit `src/` locally and upload it with clasp.

| Constraint | Value | What it means here |
| --- | --- | --- |
| Runtime | Apps Script V8 | Modern JavaScript. The npm packages are dev tools only. |
| Scope | One global scope for every file in `src/` | There is no `import`. Each top-level name must be unique across files. |
| Execution time | About 6 minutes per run | Plenty for a month of alerts. History is imported in resumable 30-day chunks. |
| Time zone | `Asia/Kathmandu`, set in `appsscript.json` | Trigger hours and parsed dates are in Kathmandu time. |
| Trigger timing | Some time within the set hour | The overlapping ranges cover any drift. |
| Gmail search | Matches threads, not messages | Messages are filtered after the search. |

To deploy and run it:

1. Run `npm run push` to upload `src/`. If `appsscript.json` changed, use `npx clasp push -f` instead, because a plain push waits for a confirmation.
2. In the script editor (`npm run open`), run `dailyRun()` once and click Allow. The triggers can't ask for permissions themselves.
3. Run `installTriggers()` once. It removes every old trigger, including `run` and the first version's `sync`, then creates the daily and monthly ones.
4. Run `firstTimeRun()`. Repeat it until the log says "Finished".
5. Check runs and their `Logger.log` output under Executions. `clasp run` and `clasp logs` need a linked Google Cloud project, and none is set up.

## Decisions

| Decision | Choice | Status |
| --- | --- | --- |
| Missed or late nights | Daily run reads 7 days; skip Email IDs already logged | Done |
| Monthly runs | A 31-day run on the 1st of each month | Done |
| History import | `firstTimeRun()` goes back 10 years in 30-day chunks and resumes after the time limit | Done |
| Sheet columns | The nine above, in that order | Done |
| Run time | 01:00–02:00 (`DAILY_RUN_HOUR = 1`). Set it to `0` for about midnight. | Open |
| More senders | eSewa and Khalti each need an alert address, a parser, and routing in `logTransactionsBetween`. Today every message goes to the Nabil parser. | Open |

## History

This is the second version. The first was a working Nabil-only logger, deleted on 2026-09-02 to start a cleaner rewrite. It used the same columns. Its files can still be read from git. For example, `git show b431658:src/NabilEmailExtractor.js` shows the alert format and sample emails.

| Date | Commit | Change |
| --- | --- | --- |
| 2026-11-13 | uncommitted | Replaced `run()` with `dailyRun`, `monthlyRun` and `firstTimeRun` around `logTransactionsBetween` |
| 2026-11-13 | `5c446f2`…`10e881b` | Added the parser, the sheet writer, and the 7-day window that skips logged emails |
| 2026-11-07 | `139c028`, `0c96fc7` | Added the architecture doc and CLAUDE.md |
| 2026-11-07 | `2c36b1d` | Added `GmailMessageReader`. `run()` now reads the last 24 hours of alerts. |
| 2026-09-02 | `b797848` | Added the daily trigger and a stub `run()` |
| 2026-09-02 | `d72cf06` | Renamed the project from nabil-txn-logger to transaction-logger |
| 2026-09-02 | `566f6e1`, `895d643` | Deleted the first version's code, README and CLAUDE.md |
| 2026-08-25 | `b431658` | First version complete: Nabil parser, `Transactions` tab, dedupe on message ID, backfill, audit |
| 2026-08-25 | `7395b92` | First version started |
