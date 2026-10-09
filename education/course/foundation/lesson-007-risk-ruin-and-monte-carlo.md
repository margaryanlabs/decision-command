# VETO ACADEMY — FOUNDATION LESSON 007
## Survival Mathematics: Expectancy, Position Size and Monte Carlo Risk

**Publishing status:** educational draft, not a validated financial planning or trading tool.
**Languages:** book + interactive learning lab RU / EN / HY (EN/HY are shorter editorial translations requiring professional technical review).

### Learning outcomes

By the end, a reader should:

1. Calculate elementary expected value, variance and recovery gains from drawdowns.
2. Distinguish arithmetic mean from multiplicative compounded equity.
3. Define maximum drawdown relative to the previous equity peak.
4. Explain why a profitable *average* does not bound losses or guarantee that a strategy can be followed.
5. Derive the binary Kelly expression only under specified known-payoff and known-probability assumptions.
6. Distinguish an *initial-capital threshold-hit rate* from liquidation, legal bankruptcy and max drawdown.
7. Interpret **terminal 95%-VaR** and **terminal 95%-Expected Shortfall** under a known toy distribution.
8. Recognise the difference between uncertainty in outcomes and uncertainty in the model itself.

### Reading path

- **Chapter 22:** Expected value, variance, losing streaks and drawdown recovery.
- **Chapter 23:** Compounding under different fractions of risk; Kelly with severe assumption limits.
- **Chapter 24:** Monte Carlo sampling, reproducibility, VaR/ES and the limitations of simulating a hypothetical world.

### Worked calculations (model values, NOT prices)

Expected gain from +2 with p=.4 and −1 with p=.6: **+0.2 units**.

Variance of this two-point distribution: **2.16 squared units**; standard deviation **≈1.4697 units**.

A 50% loss requires a 100% gain to recover. A 60% loss requires 150%.

Four consecutive losing rounds with whole-stake loss applied to 10% of current equity: **100 × .9^4 = 65.61 units**.

Binary Kelly (zero costs) p=.55, b=1: **f* = .10**, NOT a recommended real capital allocation.

### Monte Carlo Lab 007 activity

1. Begin with assumed win probability 55%, stake 5% of current capital, even-money net win (b=1), cost 10 bps of equity per round, 100 rounds, seed 42. Start equity 100 teaching units.
2. Record the theoretical round multipliers: **1.049 on a win**, **0.949 on a loss**. The cost is relative to *equity*, not notional.
3. Generate 400 deterministic pseudorandom paths. Record the median terminal equity and mean maximum drawdown.
4. Identify the share that reaches **≤50% of initial equity at ANY time**; compare with a 50% maximum drawdown from the previous high. These are DIFFERENT events.
5. Read terminal 95%-VaR as 95th percentile of `L = 100 × (1 − FinalEquity/InitialEquity)`. A negative number can be a *gain* at that quantile.
6. Read terminal 95%-ES as the mean of the worst 20 terminal losses out of 400 equally weighted paths.
7. Increase assumed stake size and model costs. Change assumed probability p from 55% to 45%. Record what changes.
8. Try a different random seed. The results may change despite identical stated assumptions, especially with only 400 paths.

### Written assessment

Write a 500-word audit of this claim:

> “Our 55%-win-rate strategy passed Monte Carlo and has 95%-VaR 10%. Therefore your money is 95% safe, and the Kelly fraction is what you should put into a 20× Bitcoin future.”

Break it into separate unverified assumptions, improper transformations of model outputs into personal claims and risks absent from the toy model. Explain why margin liquidation, path dependence, fees, correlated losses, funding and debt obligations need separate treatment.

### Grading criteria

- 30% mathematical correctness (units and definitions).
- 25% tail-loss and path-risk distinction.
- 25% validity and independence of assumptions.
- 20% refusal to generalise the toy results as account-specific advice.

The learner passes an educational exercise, **not** an investment suitability assessment.

### Model governance

The site must never infer personal bankruptcy probability or a real exchange liquidation price from this model. The UI always labels assumptions as invented, shows seed and number of paths, defines terminal VaR/ES exactly, and distinguishes modelled threshold-hit frequency from bankruptcy.

**Data: none from an exchange.** No wallet connection, brokerage order, payment, account credentials or trading bot modifications.

### Evidence base

[CFA-PORTFOLIO-MATH], [CFA-RISK-MEASURES], [KELLY-1956], [SEC-MARGIN-ACCOUNT]. See `education/research/source-register.md` for links and unsupported-inference disclaimers.

### Responsive QA matrix

Check viewport widths 280px (Fold exterior), 320px, 360px, 390px, 430px, 768px, 1024px, 1440px, plus landscape/200% zoom. Ensure Armenian and Russian labels wrap, numeric inputs don't overflow, source/reading CTA remains tappable and the percentile chart remains legible. Passing typecheck/CI cannot replace browser screenshot review at those sizes.
