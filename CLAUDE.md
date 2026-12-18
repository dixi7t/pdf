# Rules for working on this repo

## This repo and its website are PUBLIC — never put client data in them

Statements and spreadsheets used to build or test this tool belong to real
clients. Nothing from them may go into the repo, the live site, or commit
messages. That includes:

- names of people, businesses, or cardholders
- account, card, routing-as-account, check, reference, or confirmation numbers
  (including last-4 digits)
- addresses, phone numbers, emails
- real transaction lines, merchant + amount pairs, balances, or statement totals
- client file names (e.g. `clientname_llc_march.pdf`)

Exception, decided by the repo owner: **merchant names** (the business a
client paid, e.g. a restaurant or supplier) may be added to the category
directory (`MERCHANT_DIRECTORY_EXTRA` in `index.html`) so future statements
categorize automatically. Add the name only — never the store number, city,
phone, date, amount, or the rest of the transaction line.

When a code comment or README note needs an example, write a made-up one in the
same shape: `JOHN DOE`, `Acme Holdings, LLC`, `****1234`, `CHECK 1001`,
`$12.34`, `1234567890`. Commit messages describe the layout and the fix
("Capital One card: payments printed as '- $x' are credits"), never a client's
figures or file names.

Never commit client statements, spreadsheets, or exports as test fixtures.
Keep sample files outside this repo (a private repo or a local folder).

## Testing changes to the statement parser

Before pushing a parser change, run every available sample statement through
the previous build and the new build and compare the results; only the
statements the change targets may differ.
