# Money Tracker

A local spending ledger for reviewing imports, separating cash flow from personal spending, and tracking shared expenses and partial reimbursements.

Portfolio source snapshot. Examples and test fixtures are fictional. Use Node.js 24 and run the app locally.

## Run locally

Run `npm ci` and copy `.env.example` to `.env`. Set a new local password and a random session secret of at least 32 characters. Run `npm run dev -- --hostname 127.0.0.1`, then open http://127.0.0.1:3000. The app creates a new local database.

Try a fictional $90 shared grocery purchase and a $30 partial repayment. Compare the personal and cash-flow views.

Run `npm test` for the unit suite.

## Rights

The source is published for viewing. All rights reserved. No license is granted to copy, modify, or redistribute it. Third-party dependencies retain their own licenses.
