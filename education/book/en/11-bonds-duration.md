# Chapter 11. Why Bond Prices Fall When Yields Rise

## A safe repayment promise can have a falling market price

A fixed-rate bond may fall in price even if its issuer has not missed a payment. If buyers now demand a higher yield from comparable future cash flows, they generally pay less for the old fixed payment stream.

The US SEC's investor bulletin explains the inverse relationship between fixed-rate bond prices and market rates, and notes that longer maturities are often more sensitive [SEC-BONDS].

## Discounting future cash flows

For a deliberately simplified bond paying an annual coupon of 50 on a face value of 1,000 and repaying principal in three years:

**P(y) = 50/(1+y) + 50/(1+y)² + 1050/(1+y)³.**

At a 5% yield, P = 1,000. At a 6% yield, P ≈ 973.27. At a 4% yield, P ≈ 1,027.75.

The payments did not change. Their present value changed because the discount rate changed.

This example uses **annual** cash flows for teaching. Most US Treasury notes and bonds actually pay coupons **semiannually**, and market settlement uses additional date-count and accrued-interest conventions [TREASURY-PRICING]. The VETO Bond Lab explicitly uses semiannual coupons but still omits real-world market conventions.

## Coupon, yield and realised return differ

A 5% coupon on a bond with a 1,000 face value describes its payment terms. The current yield relates annual coupon income to the market purchase price. The yield to maturity (YTM) solves for the discount rate that equates all scheduled payments with price under specified assumptions.

YTM is **not** a promise of realised profit if the investor sells before maturity, encounters reinvestment differences or faces credit and other risks.

## Time to maturity changes sensitivity

Consider two hypothetical zero-coupon bonds, each paying 1,000 once. At a 5% annual yield, a one-year bond is worth about 952.38, while a ten-year bond is worth about 613.91.

At a 6% yield, those values drop to about 943.40 and 558.39. Longer-dated cash flows are much more sensitive to a given yield change.

**Modified duration** is a local approximation: **ΔP/P ≈ −D_mod × Δy**. With duration of seven, a 100-basis-point yield increase suggests a roughly 7% decline. This is only a first-order estimate, and curvature (convexity) becomes important for larger yield moves.

## Important limits

Holding to maturity may avoid selling at a depressed secondary-market price if the issuer pays as promised, but it does not eliminate opportunity cost, inflation, tax or currency exposure. Bond funds behave differently from holding a specific bond to its maturity.

Likewise, higher Treasury yields may change risk appetite and funding conditions, but **they do not constitute a self-contained Bitcoin BUY/SELL signal**.

## Reader exercise

Use the annual cash-flow formula to compute the price at yields of 4%, 5%, and 6%. Explain why a change of **100 basis points** is a one-percentage-point change, not a 100% relative change.

## Conclusion

A bond's payment promises and today's market price are distinct. Understanding this difference is the start of understanding duration, funding risk and risk-free-rate assumptions.

**Sources:** [SEC-BONDS], [TREASURY-PRICING]. **Editorial adaptation:** shorter than Russian source manuscript; pending review.
