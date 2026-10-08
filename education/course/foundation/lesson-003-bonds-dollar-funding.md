# VETO ACADEMY / FOUNDATION / LESSON 003 — DEBT, DURATION AND DOLLAR FUNDING

**Product:** VETO REAL TRADING — Finance Without Illusions
**Status:** educational lesson draft; user interface lab exists but the course is not yet accredited or complete.
**Languages:** RU / EN / HY chapter drafts and Bond Lab interface. Armenian requires professional terminology and linguistic review.

## Learning question

How can government bonds lose market value when payments remain contractually unchanged, and why can dollar funding conditions influence risk-taking without guaranteeing Bitcoin's direction?

## Learning objectives

After studying chapters 10–12, a learner should be able to:

1. Distinguish government deficits (period flows) from public debt (stock measured on a date).
2. Identify primary issuance versus secondary trading and distinguish coupon, market yield, face value and realised return.
3. Calculate present value of a fixed stream and explain the inverse price/yield relation.
4. Explain the difference between Macaulay duration and modified duration, recognising convexity and the limitations of local approximations.
5. Distinguish repo funding, bank reserves, BIS Global Liquidity Indicators and exchange order-book depth.
6. Explain why dollar credit conditions are a *candidate mechanism* for risk-asset repricing, not proof of a particular BTC movement.

## Learning journey

### Step A — Read Chapter 10: Public debt

Choose a current sovereign debt dataset and record the observation date, release date, accounting definition, currency denomination and categories of holders. Label any balance sheet quantities as stock, not flow. Identify which figures cannot prove future trading performance.

### Step B — Read Chapter 11: Price/yield mechanics

Before using the Bond Lab, compute by hand:

P(y) = 50/(1+y) + 50/(1+y)^2 + 1050/(1+y)^3.

At a yield of 5%, P = 1,000.
At a yield of 6%, P ≈ 973.27.
At a yield of 4%, P ≈ 1,027.75.

**Important:** these are *annual* payments in the text illustration. Bond Lab 003 intentionally uses **semiannual** payments and returns different repriced amounts at the same input coupon and yield.

### Step C — Use Bond Lab 003

Begin at face 1000, five years, 5% annual coupon, 5% nominal required annual yield, +100 basis-point shock. The starting price is at par in the model. Increasing yield reduces price; reducing yield increases price. Observe both full repricing and the duration-plus-convexity approximation.

Repeat for a 1-year and a 20-year bond under otherwise identical settings. Compare the percentage price changes. Explain why long cash flows have greater interest-rate exposure. Discuss what the model **does not** cover: default, market depth, accrued interest, settlement dates, taxes, options, curve shape, reinvestment and market fees.

### Step D — Read Chapter 12: Dollars outside the United States

BIS Global Liquidity Indicators measure foreign-currency credit of non-bank borrowers, not the total capacity of cryptocurrency markets. Using the BIS publication about end-March 2026, note when the data became publicly available. Explain why a backtest in March 2026 may not legally or scientifically use an observation published months later.

### Step E — Submit a claim audit

Audit this sentence:

> Rising Treasury yields mean Bitcoin will crash tomorrow because dollar liquidity is disappearing.

Separate the testable observation, proposed mechanism, unknown quantities and alternative explanations. Define the evidence required to assess the claim, without recommending a trade.

## Evaluation criteria

- 35% quantitative accuracy;
- 30% economic mechanisms and correct source use;
- 25% recognition of omitted risks and uncertainty;
- 10% clarity and terminology.

A passing educational assessment does not verify investment suitability or future trading performance.

## Primary evidence

See `education/research/source-register.md`: [TREASURY-TYPES], [TREASURY-PRICING], [TREASURY-DEBT], [SEC-BONDS], [BIS-USD-FUNDING], [BIS-GLI], [BIS-GLI-2026Q1], [NYFED-REPO], [NYFED-IMPLEMENTATION].

## Publication notes

No exchange connection, order execution, live bond prices or performance promise. This lesson is a structured draft, not a completed video class.
