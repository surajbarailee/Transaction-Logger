# Transaction Logger — Architecture

As of 2026-11-29.

## Purpose

Transaction Logger shows where your money goes. It logs your bank and wallet transactions in a Google Sheet, which you can download as Excel. Every night it reads your Gmail, keeps the emails from the senders in `TRANSACTION_SENDERS`, and adds one row per transaction to that year's tab.

Nabil, eSewa and NIMB (including NIBL, before the merger) all go to the year tabs, including up to 10 years of history. Only emails that aren't transactions, such as promotions and one-time codes, stay behind in the Raw emails tab as Not recognised.

## Overview

```text
dailyRun()       trigger, daily 01:00–02:00          last 7 days
monthlyRun()     trigger, 1st of month 03:00–04:00   last 31 days
firstTimeRun()   by hand, until "Finished"           10 years, 30 days at a time
    │
    ▼
logTransactionsBetween(start, end)   src/Code.js
    │  senders in TRANSACTION_SENDERS
    ▼
GmailMessageReader  ◄── search ──►  Gmail
    │  messages, oldest first
    ▼
skip already read  ◄── Email IDs ──  Raw emails tab
    │  new emails
    ▼
parser for the sender's domain       parsersByDomain() in src/Code.js
    │  transactions                       │  every email, with its status
    ▼                                     ▼
year tabs: 2024, 2025, …              Raw emails tab
```

`parseRaw()` takes a shortcut through the same parsers:

```text
parseRaw()   by hand, after a parser is added or learns a new format
    │  Raw emails that aren't Parsed, with their saved text
    ▼
parser for the sender's domain  ──►  year tabs, and the new status back into Raw
```

`reparseYearTabs()` refreshes rows that are already in the year tabs:

```text
reparseYearTabs()   by hand, after a parser changes how it labels transactions
    │  each year-tab row, matched to its Raw email by Email ID
    ▼
parser for the sender's domain  ──►  the same row, overwritten in place, then sorted and formatted
```

All of this runs inside one Apps Script project bound to the Google Sheet. Trigger times are Kathmandu time.

## Runners

The editor's Run button can't pass arguments, so every runner takes none. The first three pick a time range and hand it to `logTransactionsBetween(start, end)`.

| Runner | Started by | Range | Why |
| --- | --- | --- | --- |
| `dailyRun()` | Trigger, every day 01:00–02:00 | Last 7 days | Normal logging. Up to six missed nights in a row fix themselves. |
| `monthlyRun()` | Trigger, 1st of each month 03:00–04:00 | Last 31 days | Catches anything a longer outage made the daily runs miss |
| `firstTimeRun()` | You, by hand | 10 years back, 30 days at a time | Imports your whole history, and the history of any sender you add later |
| `parseRaw()` | You, by hand | Every Raw email that isn't Parsed | Applies a new or extended parser to saved emails that aren't Parsed yet, without reading Gmail |
| `reparseYearTabs()` | You, by hand | Every year-tab row | Relabels existing rows after a parser change. It overwrites the nine columns of each row whose email still parses, and never adds or removes rows. |

Every runner skips emails already in the Raw emails tab, so any of them can be repeated without creating duplicates.

Runs also take turns. Each one holds the script lock while it writes to the sheet, so the nightly trigger and a run you start by hand can't interleave. A run that waits more than 2 minutes for the lock fails, and the next one catches up.

`firstTimeRun()` stops after about 5 minutes, because Apps Script ends any run at about 6. Before it stops, it saves how far back it got.
- **Log says "Reached …":** run it again and it carries on from that point.
- **Log says "Finished":** it clears its progress. Running it again later re-reads the full 10 years and adds only emails that aren't in Raw yet, such as a newly added sender's.

## Senders

Transactions are recognised by who sent the email. `TRANSACTION_SENDERS` in `src/Code.js` lists the senders every run reads:

| Account | Sender | Notes |
| --- | --- | --- |
| Nabil | `txn-alert@nabilbank.com` | Current alerts |
| Nabil | `nabil-noreply@nabilbank.com` | Older alerts |
| eSewa | `donotreply@esewa.com.np` | |
| NIMB | `donot_reply@nimb.com.np` | Current alerts |
| NIMB | `info@nimb.com.np` | Older alerts |
| NIMB | `info@nibl.com.np` | NIBL, before it merged into NIMB in 2023. Same account. |

Left out on purpose:
- **Khalti** sends payment codes, not receipts.
- **`sys-alert@nabilbank.com`** sends fixed deposit receipts. The savings debit already arrives as a Nabil alert.
- **Standard Chartered** is an old account.
- **Shops and subscriptions** would double-count, because the same purchase already shows up as a bank or wallet debit. Banks and wallets are where the money actually moves.

To add a sender, add its address to the list, push, and run `firstTimeRun()` to pull in its history. Add it when no import is part way: an import that's part way doesn't go back over the stretch it has already read.

## How one range is logged

1. `logTransactionsBetween` takes the script lock.
2. `GmailMessageReader` runs one search that covers every sender in `TRANSACTION_SENDERS`, padded by a day on each side:
   - The query is `in:anywhere {from:txn-alert@nabilbank.com from:donotreply@esewa.com.np …} after:<start − 1 day> before:<end + 1 day>`.
   - Times are in Unix seconds.
   - `in:anywhere` includes Spam and Trash.
3. It asks for 100 threads at a time and starts each page after the threads already returned, because Gmail can return a short page. It stops when a page comes back empty, then expands each thread into its messages.
4. It keeps a message only if both of these hold:
   - its own date is inside the range
   - its From address is on the list

   Search matches whole threads, so this step removes messages from other people or from outside the range.
5. It drops duplicate message IDs and sorts the rest oldest first.
6. `logTransactionsBetween` drops every message whose Email ID is already in the Raw emails tab.
7. Each remaining email goes to the parser for its sender's domain, from `parsersByDomain()`. The parser reads the email's plain text and returns a transaction, or nothing. If it throws, or returns a date that isn't valid, that email alone is marked Not recognised and the reason is logged.
8. The transactions are appended to the tab for their year, and that tab is sorted by date. A year's tab is created the first time it's needed.
9. Every email is appended to the Raw emails tab with its status. The run logs how many were parsed, not recognised, or have no parser yet.

## Tabs

### Year tabs

Each year has its own tab, named `2024`, `2025` and so on. `TransactionSheet` creates a year's tab with these headers when the first transaction from that year arrives.

| Column | Example | Notes |
| --- | --- | --- |
| Date | 10 Nov 2026 14:13 | When the bank says it happened, in Kathmandu time. It also picks the tab. An eSewa bank withdrawal carries no time, so it uses the time its email arrived. |
| Account | Nabil | `Nabil`, `eSewa`, `NIMB`, or `NIMB USD` for the dollar account, whose amounts are in USD |
| To / From | SAMPLE STORE PVT LTD | The merchant, person, wallet or account, or a plain label such as `Cash withdrawal`, `ATM charge`, `IPS fee` or `Remittance`. When the text isn't recognised, its first 60 characters. |
| Direction | OUT | `IN` or `OUT` |
| Amount | 1,250.00 | Always positive. Direction says which way the money went. |
| Type | PAYMENT | `TRANSFER` for money moving between your own accounts, so it isn't counted as spending: loads into your eSewa wallets, eSewa loads from your bank, transfers to your own account numbers or your own name, and fixed deposits. Everything else is `PAYMENT`, including loads into Khalti, because Khalti sends no receipts and the load is the only record of that spending. Your wallet and account numbers and your name are in the gitignored `src/Env.js`. |
| Balance | 45,000.00 | The account balance after the transaction. Blank for eSewa, whose emails don't give it. |
| Remarks | MPAY FPQR,000000000Ab1,SAMPLE STORE PVT LTD | The bank's raw text. For eSewa, the transaction code. |
| Email ID | 18c2f… | The Gmail message ID, stored as text. A tab never takes the same Email ID twice, even within one run. |

You can add your own columns, such as Category, but only to the right of Email ID. The code finds the Email ID column by its position. When a tab is sorted, your extra columns move with their rows.

Every run that adds rows also formats the tab: a dark green header, alternating row shades, one-line rows, `IN` amounts in green, `OUT` amounts in red, and `TRANSFER` rows in grey italics. The run replaces the tab's conditional formatting rules, so a rule you add by hand doesn't last. Use a filter view instead.

The old `Transactions` tab is no longer written. Once the year tabs hold everything, you can delete it.

### Monthly spending

The first tab. The script rebuilds it after every daily and monthly run, `parseRaw()`, `reparseYearTabs()` and a finished import, so don't edit it by hand.

| Column | Example | Notes |
| --- | --- | --- |
| Month | Nov 2026 | Newest month first |
| Nabil, eSewa, NIMB | 12,500 | That account's spending in the month, in NPR |
| Total (NPR) | 48,000 | The three accounts added up. Darker red means a bigger month. |
| NIMB (USD) | 25.00 | Spending on the dollar account, kept apart because it's in USD |

Spending means every `OUT` row whose type is `PAYMENT`. Transfers between your own accounts are left out. Cash withdrawals, bank fees, Khalti loads, and money sent or lent to people count.

### Raw emails

A copy of every email from a listed sender, one row each.

| Column | Example | Notes |
| --- | --- | --- |
| Date | 2026-11-10 14:13 | When the email arrived |
| Sender | donotreply@esewa.com.np | The From address |
| Subject | eSewa Transaction Notification | |
| Status | No parser yet | See below |
| Email ID | 18c2f… | The Gmail message ID. It is the record of what has been read. |
| Text | Dear Customer, … | The email's plain text, up to 49,000 characters, because a cell holds 50,000 |

| Status | Meaning |
| --- | --- |
| Parsed | The transaction is in its year's tab |
| Not recognised | The sender has a parser, but it found no transaction. Usually a promotion or a one-time code, sometimes an alert format the parser hasn't learned yet, or a parser error, whose reason is in that run's log. |
| No parser yet | No parser exists for this sender's domain. These rows are the to-do list for new parsers. |

Rows are kept one line tall. Click a Text cell to read the whole email.

## Runtime and deployment

The code runs as a Google Apps Script project bound to the Google Sheet, so there is no server to host. You edit `src/` locally and upload it with clasp.

| Constraint | Value | What it means here |
| --- | --- | --- |
| Runtime | Apps Script V8 | Modern JavaScript. The npm packages are dev tools only. |
| Scope | One global scope for every file in `src/` | There is no `import`. Each top-level name must be unique across files. |
| Execution time | About 6 minutes per run | Plenty for a month of email. History is imported in resumable 30-day chunks. |
| Runs at once | Up to 30 per user | Runs take turns through the script lock (`withScriptLock` in `src/Code.js`), one 30-day chunk at a time. |
| Tab size | A new tab has 1,000 rows | `firstAppendRow` in `src/SheetRows.js` adds rows before an append that would pass the end. |
| Time zone | `Asia/Kathmandu`, set in `appsscript.json` | Trigger hours and parsed dates are in Kathmandu time. |
| Trigger timing | Some time within the set hour | The overlapping ranges cover any drift. |
| Gmail search | Matches threads, not messages | Messages are filtered after the search. |

To deploy and run it:

1. Create `src/Env.js` with `const OWN_WALLETS = ['<wallet>', '<wallet>'];`, `const OWN_ACCOUNTS = ['<account>', '<account>'];` and `const OWN_NAME = '<your name>';`. These mark transfers between your own accounts. Git ignores the file, which keeps the values out of the repo, and clasp pushes it with the rest of `src/`. Every run fails while it is missing.
2. Run `npm run push` to upload `src/`. If `appsscript.json` changed, use `npx clasp push -f` instead, because a plain push waits for a confirmation.
3. In the script editor (`npm run open`), run `installTriggers()` once and click Allow. The triggers can't ask for permissions themselves. It removes every old trigger, including `run` and the first version's `sync`, then creates the daily and monthly ones.
4. Run `firstTimeRun()`. Repeat it until the log says "Finished".
5. When a parser is added or learns a new format, push, then run `parseRaw()`. It skips rows already Parsed. When a parser changes how it labels transactions, push, then run `reparseYearTabs()` to relabel the rows already in the year tabs.
6. Check runs and their `Logger.log` output under Executions. `clasp run` and `clasp logs` need a linked Google Cloud project, and none is set up.

## Decisions

| Decision | Choice | Status |
| --- | --- | --- |
| Missed or late nights | Daily run reads 7 days; skip Email IDs already read | Done |
| Monthly runs | A 31-day run on the 1st of each month | Done |
| History import | `firstTimeRun()` goes back 10 years in 30-day chunks and resumes after the time limit | Done |
| Sheet columns | The nine in the year tabs, in that order | Done |
| Sender list | `TRANSACTION_SENDERS` in `src/Code.js`. It replaced the ticks in the Senders tab, which `scanSenders()` filled. Both were removed, because the senders are known. | Done |
| Raw emails | A Raw emails tab with a copy of every email from a listed sender, and its status | Done |
| Parsing | One parser per sender domain, chosen in `parsersByDomain()`: Nabil, eSewa, and NIMB for both NIMB and NIBL | Done |
| Own transfers | `TRANSFER` when the counterparty is one of your wallets or accounts, or your name. Only the extracted counterparty is checked, because Nabil's text also names your own source account. | Done |
| Khalti loads | `PAYMENT`, because Khalti sends no receipts | Done |
| Relabelling | `reparseYearTabs()` overwrites rows in place from their saved emails, instead of deleting and re-adding them | Done |
| Look | Header, banding and colour rules applied by `format()` on every run that adds rows | Done |
| Monthly spending | A `Monthly spending` tab rebuilt by the script, instead of formulas that would need a new range every year. Loans count as spending. | Done |
| Year tabs | One tab per year (`2024`, `2025`, …) instead of `Transactions`, filled by re-running the import | Done |
| Run time | 01:00–02:00 (`DAILY_RUN_HOUR = 1`). Set it to `0` for about midnight. | Open |
| Runs at once | Runs take turns through the script lock | Done |
| Spam | Read. `in:anywhere` includes Spam and Trash, so a real alert that Gmail misfiled is still logged. So is a forged alert that landed in Spam. Adding `-in:spam` would trade the first for the second. | Open |

## History

This is the second version. The first was a working Nabil-only logger, deleted on 2026-09-02 to start a cleaner rewrite. It used the same columns. Its files can still be read from git. For example, `git show 9ab6af9:src/NabilEmailExtractor.js` shows the alert format.

| Date | Commit | Change |
| --- | --- | --- |
| 2026-11-13 | `fd73674`…`21ac1ca` | Added the Raw emails tab, year tabs, parser routing by sender domain, and `parseRaw`. The ticked senders replace `TRANSACTION_SENDERS`. After a review: runs take turns through a script lock, Gmail pages start after the threads already returned, a parser error marks only its own email, and a run with no ticked sender fails. |
| 2026-11-13 | `d3b8d9c`, `825a144` | Added `scanSenders` and the Senders tab. Email text now goes into the sheet as plain text. |
| 2026-11-13 | `62b1946`…`76415b1` | Replaced `run()` with `dailyRun`, `monthlyRun` and `firstTimeRun` around `logTransactionsBetween` |
| 2026-11-13 | `e283b92`…`929cbde` | Added the parser, the sheet writer, and the 7-day window that skips logged emails |
| 2026-11-07 | `095c723`, `f55593f` | Added the architecture doc and CLAUDE.md |
| 2026-11-07 | `8dc35fe` | Added `GmailMessageReader`. `run()` now reads the last 24 hours of alerts. |
| 2026-09-02 | `ebf0a64` | Added the daily trigger and a stub `run()` |
| 2026-09-02 | `82f02f6` | Renamed the project from nabil-txn-logger to transaction-logger |
| 2026-09-02 | `f7849f7`, `00d1043` | Deleted the first version's code, README and CLAUDE.md |
| 2026-08-25 | `9ab6af9` | First version complete: Nabil parser, `Transactions` tab, dedupe on message ID, backfill, audit |
| 2026-08-25 | `cb86aea` | First version started |
