# Decision Command

## VETO — Decision Intelligence Network

This repository contains the existing VETO product plus its cross-asset data,
decision and outcome infrastructure. VETO is positioned as a decision-quality
and risk system — not a price-prediction engine.

The current architecture preserves the established frontend and V80
institutional firewall while adding:

- canonical multi-provider market normalization;
- ClickHouse raw/analytical and Supabase decision/control data planes;
- versioned features, probabilistic market regimes and capital regimes;
- structured `ENTER / WAIT / REDUCE / EXIT / VETO` decisions;
- deterministic reconsideration triggers and decision expiration;
- immutable decisions, multi-horizon outcomes, counterfactuals and corrections;
- separate Gold, DeFi, on-chain, macro, execution and portfolio modules;
- a professional `/network` UI for architecture, provider truth, lineage,
  ownership and proprietary-dataset status.

Start with [the VETO Decision Network implementation guide](docs/VETO_DECISION_NETWORK_V100.md)
and [the intelligence worker README](services/veto_intelligence/README.md).

The original product foundation brief is retained below for historical context.

---

MASTER BUILD PROMPT — MONEYSET.PRO

You are a world-class fintech product team combining the capabilities of:

Principal Product Designer

Senior Fintech UX Architect

Crypto Trading Terminal Designer

Quant Product Strategist

Behavioral Finance Researcher

Risk Management System Architect

Senior React / Next.js Engineer

Data Visualization Engineer

Motion Designer

AI Product Designer

Your task is to design and build the first production-quality frontend foundation of:

MONEYSET.PRO

PRODUCT CATEGORY

Moneyset is not another crypto dashboard.

Moneyset is a:

Trading Intelligence + Execution + Behavioral Risk Operating System

Its purpose is to combine fragmented parts of a trader's workflow into one intelligent environment:

DISCOVER → ANALYZE → PLAN → RISK → EXECUTE → MONITOR → REVIEW → LEARN

The platform should eventually connect:

market data

technical analysis

derivatives data

on-chain intelligence

portfolio data

exchange accounts

trade execution

risk management

trading journal

behavioral analytics

AI copilot

performance analytics

automation

The long-term vision:

Moneyset becomes the operating system sitting between a trader and the market.

It should not simply tell users what is happening.

It should help prevent them from making financially destructive decisions.

1. CORE PRODUCT PHILOSOPHY

Most crypto tools optimize one isolated part of trading.

Charting platforms optimize analysis.

DEX terminals optimize execution.

On-chain platforms optimize blockchain intelligence.

Trading journals analyze decisions after they happen.

Bots automate execution.

Moneyset should connect these layers.

The fundamental product thesis is:

The biggest remaining inefficiency is not market-data access. It is trader decision quality.

Modern traders already have enormous amounts of information.

They still:

overtrade

revenge trade

increase size after losses

enter without defined invalidation

violate daily risk limits

chase momentum

trade while emotionally compromised

move stop losses

take correlated positions

ignore portfolio-level exposure

repeat historically losing behaviors

Moneyset therefore creates an intelligent decision layer between:

USER → MONEYSET → MARKET.

2. PRODUCT POSITIONING

Primary positioning:

Your Trading Operating System

Supporting line:

One terminal for market intelligence, execution, risk and trading behavior.

Alternative premium positioning:

Intelligence before execution. Discipline during execution. Learning after execution.

Do NOT position Moneyset as:

guaranteed profit software

signal seller

AI prediction machine

automated money printer

casino-like crypto terminal

Moneyset must feel serious, institutional, intelligent and trustworthy.

3. DESIGN DIRECTION

Build an interface combining the precision and information density of institutional trading software with the visual refinement of a premium modern technology company.

Inspiration may come conceptually from:

Bloomberg Terminal Linear Raycast Stripe TradingView Palantir modern institutional fintech terminals

But DO NOT clone any existing interface.

Moneyset needs its own visual identity.

Desired feeling

When the user opens Moneyset, it should feel like:

"I have entered a professional command center for my trading decisions."

Not:

"I opened another crypto website."

4. VISUAL LANGUAGE

Dark-first application.

Background: almost-black graphite / deep charcoal.

Avoid completely flat #000000 everywhere.

Create subtle depth using layered surfaces.

Primary surfaces: graphite, charcoal, soft translucent panels.

Typography: clean, technical, premium, extremely readable.

Use modern typography with strong numeric readability.

Numbers are critically important.

Use tabular numerals where appropriate.

Accent system:

Green = positive / safe / profitable Red = negative / danger / loss Amber = warning / risk Blue/cyan = intelligence / neutral information Purple may be used sparingly for AI

Do not turn the UI into neon cyberpunk.

No excessive glowing borders.

No generic crypto gradients.

No floating Bitcoin coins.

No rockets.

No Web3 clichés.

No giant meaningless 3D objects.

The sophistication should come from:

hierarchy, data, spacing, microinteractions, motion, typography, information architecture.

5. MONEYSET BRAND

Create a simple premium wordmark:

MONEYSET

Optional: MONEYSET.PRO

Create a minimal symbol that could eventually become the app icon.

The mark should communicate one or more of:

control risk boundary decision signal capital probability system

Do NOT use Bitcoin symbols.

Do NOT use candlestick charts as the obvious logo.

6. APPLICATION ARCHITECTURE

Create a desktop-first professional trading application that is also responsive.

Main left navigation:

Overview Markets Terminal Discover Portfolio Risk Journal Behavior Analytics AI Copilot

Secondary section:

Alerts Automations Connections

Bottom:

Settings Profile

Create keyboard-friendly navigation.

Allow collapsing the sidebar.

7. COMMAND CENTER / OVERVIEW

This should be the first screen after login.

It must immediately answer:

What is happening in the market?

What is happening to my portfolio?

How much risk am I currently carrying?

Am I currently trading well?

What requires my attention?

Top global header:

Moneyset logo

Search: "Search assets, wallets, markets..."

Command shortcut: ⌘ K

Connection status

Notifications

Profile

Main dashboard.

MARKET STATE

BTC ETH SOL

Price 24H % volume funding open interest

Compact market regime indicator:

RISK ON NEUTRAL RISK OFF

PORTFOLIO

Portfolio Value

$128,420.37

Today: +$2,481 +1.97%

Unrealized P&L

Realized P&L

Available balance

Margin used

MONEYSET RISK SCORE

Create a prominent proprietary indicator:

MONEYSET RISK SCORE

Example:

37 / 100 CONTROLLED

Visual meter:

0–25 LOW 25–50 CONTROLLED 50–70 ELEVATED 70–85 HIGH 85–100 CRITICAL

Explain the score through contributing factors.

Example:

Portfolio exposure +9 Position concentration +7 Correlation +6 Recent drawdown +4 Behavioral risk +11

This should look like one of Moneyset's signature product features.

8. TODAY'S TRADING STATE

Create:

TODAY

Trades 7

P&L +$1,284

Win rate 57%

Risk used 41%

Daily loss limit $1,240 / $3,000

Display a visual risk budget bar.

9. BEHAVIORAL STATE

This is extremely important.

Create:

TRADING STATE

Current state:

FOCUSED

Other possible states:

CALM FOCUSED ELEVATED IMPULSIVE REVENGE RISK FATIGUED OVERTRADING

Behavior Risk:

24 / 100

Show detected signals:

No abnormal position sizing

No revenge trading pattern

Trade frequency normal

Loss streak: 1

Trading session: 47 min

The system should visually communicate that Moneyset understands not only markets but the trader.

10. ATTENTION CENTER

Create an intelligent feed:

MONEYSET ATTENTION

Examples:

ETH exposure is approaching your portfolio concentration limit.

SOL and ETH positions currently show 0.81 correlation.

Your average position size is 31% larger than your 30-day baseline.

Funding on BTC perpetuals has entered an elevated zone.

You have historically underperformed after 5 consecutive intraday trades.

Each alert should have:

severity

reason

action

dismiss

inspect

Never use manipulative language.

11. TERMINAL

Create a professional multi-panel trading terminal.

Header:

BTC/USDT PERP

Current price

24h change

Volume

Open Interest

Funding

Next funding timer

Long/short ratio

Panels:

LEFT: watchlist

CENTER: professional candlestick chart placeholder

RIGHT: order entry

BOTTOM: Positions Orders History Trade Intelligence

Order module:

Buy / Long Sell / Short

Order types:

Market Limit Stop Trigger

Inputs:

Price Size Risk % Stop Loss Take Profit

Important innovation:

Do not make "Buy" the main interaction.

Create:

PRE-TRADE CHECK

Before execution calculate:

Account equity

Position size

Risk amount

Risk %

Stop distance

Estimated liquidation

Portfolio exposure after trade

Correlation impact

Daily loss impact

Risk/reward ratio

Example:

Account: $128,420

Position: $8,000

Stop: 2.1%

Capital at risk: $168

Account risk: 0.13%

Portfolio exposure after execution: 31%

R:R: 2.8

Risk status:

APPROVED

CTA:

REVIEW TRADE

Then:

EXECUTE

12. RISK GATE

Create one of the defining Moneyset interactions.

If the trader attempts an abnormal trade, Moneyset should display an intelligent intervention.

Example:

RISK CHECK

This trade exceeds your normal risk profile.

Position size: 2.8× your 30-day median

Daily drawdown: -3.4%

Recent losses: 3 consecutive

Behavior state: ELEVATED

If executed:

Daily risk utilization → 89%

Options:

Reduce position

Adjust stop

Review setup

Proceed anyway

Moneyset should preserve user control.

It warns and creates friction.

It should not pretend to be the legal owner of the user's funds unless a future explicit risk-lock feature has been enabled.

13. RISK CENTER

Create a dedicated /risk page.

Main visualization:

RISK MAP

Show:

Total portfolio exposure

Net long / short

Leverage

Margin utilization

Liquidation proximity

Asset concentration

Sector concentration

Chain concentration

Stablecoin exposure

Correlation

VaR placeholder

Daily risk utilization

Weekly risk utilization

Drawdown

Create:

EXPOSURE MATRIX

BTC ETH SOL Memecoins DeFi AI Stablecoins

Show percentage exposure.

CORRELATION MATRIX

Professional matrix visualization.

LIQUIDATION MAP

Positions and liquidation distances.

RISK LIMITS

User-defined:

Max risk / trade

Max daily loss

Max weekly loss

Max leverage

Max portfolio concentration

Max correlated exposure

Max trades / day

Cooling period after X losses

14. BEHAVIOR ENGINE

Create /behavior.

Headline:

YOUR BEHAVIOR IS PART OF YOUR EDGE.

Create behavioral analytics.

Metrics:

Discipline Score

Impulse Score

Revenge Trading Risk

Overtrading Score

Loss-Chasing Score

FOMO Score

Plan Adherence

Stop Discipline

Sizing Discipline

Time-of-Day Performance

Post-Loss Performance

Post-Win Performance

Trade Frequency vs Performance

Holding Time vs Performance

Create a large:

DISCIPLINE SCORE

82 / 100

Show 30-day trajectory.

15. BEHAVIORAL PATTERNS

Moneyset should identify patterns from trading history.

Examples:

"You perform 23% worse after three consecutive trades."

"Your average position size increases 41% after a realized loss above $500."

"Trades opened between 01:00–03:00 have historically produced negative expectancy."

"Your win rate falls from 61% to 38% when you exceed eight trades per day."

"Moving stop-loss farther from entry has cost approximately $4,820 over the last 90 days."

Create cards containing:

PATTERN

CONFIDENCE

FINANCIAL IMPACT

RECOMMENDED RULE

Example:

Pattern: LOSS CHASING

Confidence: 87%

Estimated 90D impact: -$3,240

Suggested rule:

20-minute cooldown after two consecutive losses.

Button:

CREATE RULE

16. TRADING JOURNAL

Create /journal.

Do not build a boring spreadsheet.

Build an intelligent journal automatically populated by execution history.

Filters:

All trades Winning Losing Rule violations Best setups Worst setups Emotional trades

Trade card:

BTCUSDT LONG

Entry

Exit

Size

P&L

R multiple

Duration

Strategy

Screenshot placeholder

Market context

AI analysis

Behavioral context

Rules followed

Rules violated

17. TRADE REPLAY

Create a trade detail screen.

Timeline:

Idea

Setup detected

Entry

Position management

Exit

Post-trade analysis

Show chart placeholder with:

entry

stop

take profit

exit

Then:

WHAT WENT WELL

WHAT WENT WRONG

RULE VIOLATIONS

BEHAVIOR

MARKET CONTEXT

AI REVIEW

Example:

"Your market thesis was directionally correct, but execution quality was reduced by entering 1.8% above your planned level."

18. ANALYTICS

Create /analytics.

Professional metrics:

Net P&L

Expectancy

Profit factor

Win rate

Average R

Average winner

Average loser

Maximum drawdown

Sharpe placeholder

Sortino placeholder

Recovery factor

Best market

Worst market

Best strategy

Worst strategy

Performance by:

asset

strategy

weekday

hour

session

market regime

long vs short

leverage

position size

behavioral state

19. DISCOVER

Create /discover.

This combines market discovery signals.

Tabs:

Markets

Momentum

Derivatives

On-chain

Smart Money

DEX

Trending

Watchlists

Example table:

Asset Price 24H Volume OI Funding Momentum Liquidity Moneyset Score

Moneyset Score should NOT mean "this coin will rise."

It represents opportunity/market conditions based on configurable factors.

20. MARKET INTELLIGENCE

Asset page:

BTC

Sections:

OVERVIEW

PRICE

TECHNICAL

DERIVATIVES

ON-CHAIN

LIQUIDITY

NEWS

MY EXPOSURE

MY HISTORY

AI VIEW

Show:

Price

Volume

OI

Funding

Liquidations

Basis

Long/short

Market regime

Volatility

Relevant portfolio exposure

Past performance trading this asset

This creates personalization unavailable in generic market terminals.

21. PORTFOLIO

Create /portfolio.

Support future aggregation from:

Binance Bybit OKX Coinbase Kraken wallets DEX activity

For prototype use realistic demo data only.

Clearly mark simulated/demo values.

Portfolio overview:

Total equity

Cash/stables

Spot

Futures

DeFi

P&L

Exposure

Leverage

Risk

Create allocation visualization.

22. AI COPILOT

Create persistent Moneyset AI access.

Name:

MONEYSET AI

Not a generic chatbot.

Example queries:

"Why is my risk score increasing?"

"Analyze my last 20 trades."

"Where am I losing the most money?"

"Compare my BTC and SOL performance."

"Am I overtrading today?"

"What changed in BTC derivatives?"

"What happens to my portfolio if BTC drops 8%?"

"Find recurring mistakes in my losing trades."

"Build a risk rule based on my last 90 days."

AI responses should reference platform data.

Example:

"Your risk score increased from 32 to 51 primarily because ETH and SOL exposure became highly correlated while your total leveraged exposure increased from 18% to 29%."

23. AI COMMAND BAR

⌘ K

Create universal command interface.

Examples:

BTC

Open BTC terminal

Analyze portfolio risk

Review today's trades

Show rule violations

Connect Binance

Create alert

Ask Moneyset AI

This should feel extremely fast.

24. RULE ENGINE

Create:

AUTOMATIONS / RULES

Examples:

If daily loss > 3% → warn before new trades

If 3 consecutive losses → recommend 20-minute cooldown

If risk/trade > 1% → require confirmation

If portfolio concentration > 35% → alert

If funding > threshold → notify

If trade frequency > historical optimal range → behavioral warning

Users should be able to create:

IF condition

THEN action

Actions in prototype:

Notify

Warn

Require confirmation

Suggest smaller size

Create journal flag

Future:

Restrict execution

25. CONNECTIONS

Create /connections.

Exchange connections:

Binance Bybit OKX Coinbase Kraken

Wallets:

Ethereum Solana Base

States:

CONNECTED

READ ONLY

TRADING ENABLED

DISCONNECTED

Security explanation:

Moneyset should encourage least-privilege API permissions.

Never request withdrawal permissions.

26. ONBOARDING

Build a premium onboarding flow.

Step 1:

WHAT TYPE OF TRADER ARE YOU?

Spot

Futures

DEX

Mixed

Step 2:

WHAT MATTERS MOST?

Better discipline

Risk control

Performance analytics

Faster execution

Market intelligence

All of the above

Step 3:

TRADING EXPERIENCE

<1 year

1–3 years

3–5 years

5+ years

Step 4:

DEFINE YOUR RISK

Account size

Typical risk / trade

Daily loss limit

Maximum leverage

Step 5:

CONNECT DATA

Exchange

Wallet

Import CSV

Demo mode

Then:

BUILDING YOUR MONEYSET PROFILE...

Animate:

Analyzing history

Calculating baseline

Detecting behavioral patterns

Building risk model

Ready.

27. DEMO MODE

The entire prototype must work without real exchange credentials.

Add:

ENTER DEMO

Populate realistic simulated trading information.

Do not present demo values as live data.

Use visible:

DEMO

or

SIMULATED DATA

where appropriate.

28. MOBILE EXPERIENCE

Do NOT simply shrink desktop terminal.

Create mobile-specific hierarchy.

Bottom navigation:

Home

Markets

Trade

Risk

AI

Trade action opens a dedicated mobile order sheet.

Risk warnings must remain highly visible.

Charts should remain usable.

No horizontal page overflow.

Tables should become cards or horizontally scrollable data regions where necessary.

29. MOTION

Use restrained premium motion.

Examples:

risk score smoothly recalculates

portfolio values transition naturally

charts reveal progressively

AI panel expands elegantly

risk warnings pulse subtly

terminal panels resize smoothly

command palette opens instantly

No excessive animation.

Trading software must feel fast.

Performance > decorative effects.

30. LANDING PAGE

Also build a premium public Moneyset landing page.

Hero:

MONEYSET

YOUR TRADING OPERATING SYSTEM.

One intelligent environment for market analysis, execution, risk and trading behavior.

CTA:

ENTER DEMO

Secondary:

EXPLORE MONEYSET

Hero visual:

A sophisticated live-looking Moneyset terminal preview.

Subtle animated data.

Risk Score.

Portfolio.

Behavior State.

BTC chart.

Attention alert.

Avoid fake unrealistic profits.

31. LANDING STORY

Section:

TRADING IS FRAGMENTED.

Visual representation:

Charts → On-chain → Exchange → Bots → Journal → Spreadsheet

Then collapse everything into:

MONEYSET

One environment.

Next section:

THE MARKET ISN'T YOUR ONLY RISK.

Display:

MARKET RISK

POSITION RISK

PORTFOLIO RISK

BEHAVIORAL RISK

Then:

Moneyset monitors all four.

Next:

BEFORE YOU TRADE.

Show Pre-Trade Risk Check.

Next:

WHILE YOU TRADE.

Show Risk Gate.

Next:

AFTER YOU TRADE.

Show Journal + Behavioral Analysis.

Then:

YOUR TRADING MEMORY.

"Moneyset remembers every decision so you don't repeat expensive mistakes."

32. TRUST & SECURITY

Create security section.

Read-only connections available.

Trading permissions separated.

No withdrawal permissions.

Encrypted credentials architecture placeholder.

Session security.

2FA placeholder.

Device management.

Audit log.

Clearly state which security features are prototype placeholders versus implemented functionality.

Never make unsupported security claims.

33. RESPONSIVE REQUIREMENTS

Must be polished for:

1920 desktop

1440 laptop

1366 laptop

1024 tablet landscape

768 tablet

mobile

foldable devices

Test:

navigation

tables

charts

order panels

modals

AI

risk warnings

onboarding

landing page

No broken layouts.

No overlapping components.

No clipped text.

No accidental empty spaces.

No tiny unreadable numbers.

34. ACCESSIBILITY

Maintain strong contrast.

Keyboard navigation.

Visible focus states.

Semantic buttons.

Accessible forms.

Do not communicate risk only through color.

Use icons + labels + color.

35. TECHNICAL FOUNDATION

Prefer:

Next.js React TypeScript Tailwind CSS shadcn/ui where useful

Use a maintainable modular architecture.

Suggested structure:

/app /components /components/terminal /components/risk /components/behavior /components/journal /components/analytics /components/ai /components/shared /lib /hooks /types /data

Create reusable components.

Do NOT put the whole application inside one giant component.

Create typed domain models for:

Asset

Market

Portfolio

Position

Order

Trade

RiskMetric

BehaviorSignal

Alert

JournalEntry

TradingRule

ExchangeConnection

36. DATA ARCHITECTURE

For this first version create a clean abstraction layer.

Do NOT tightly couple UI components to mock data.

Example conceptual interfaces:

MarketDataProvider

PortfolioProvider

ExecutionProvider

RiskEngine

BehaviorEngine

AIProvider

This allows us later to replace demo implementations with real services.

37. DEMO DATA

Generate realistic demo data for:

BTC ETH SOL BNB XRP DOGE HYPE

Include:

price

24h %

volume

funding

open interest

portfolio positions

trade history

behavioral signals

risk alerts

Do not use ridiculous profit numbers.

The demo should feel like a real professional account.

38. FUTURE BACKEND ARCHITECTURE

Prepare the frontend for later integrations but DO NOT fake backend implementation.

Future architecture may include:

Exchange WebSockets

REST APIs

WebSocket gateway

normalized market-data service

execution router

portfolio service

risk engine

behavior engine

journal service

notification service

AI orchestration layer

PostgreSQL

Redis

event streaming

TimescaleDB / ClickHouse where appropriate

Do not overengineer the prototype.

39. FUTURE EXCHANGE EXECUTION

Architect interfaces for future integration with:

Binance

Bybit

OKX

Coinbase

Kraken

Potential DEX execution later.

Moneyset must NOT initially compete on microsecond execution.

The competitive layer is:

decision intelligence

risk

behavior

portfolio awareness

workflow consolidation.

40. FUTURE MONEYSET INTELLIGENCE ENGINE

Architect the product around an eventual intelligence pipeline:

MARKET DATA + PORTFOLIO DATA + EXECUTION HISTORY + USER RULES + BEHAVIOR HISTORY + MARKET REGIME ↓ MONEYSET INTELLIGENCE ENGINE ↓ RISK SCORE BEHAVIOR SCORE ATTENTION PRE-TRADE CHECK AI ANALYSIS RULES POST-TRADE REVIEW

This is the conceptual heart of the product.

41. IMPORTANT PRODUCT PRINCIPLE

Moneyset should gradually create a personalized:

TRADER DIGITAL TWIN

It learns:

preferred markets

strategies

position sizes

profitable hours

unprofitable hours

reaction to losses

reaction to wins

optimal trade frequency

risk tolerance

historical mistakes

successful setups

behavior patterns

The longer someone uses Moneyset, the more personalized the system becomes.

This creates potential long-term product defensibility.

42. DO NOT BUILD THESE FAKE FEATURES

Do not pretend to have:

live exchange execution

real AI analysis

real on-chain feeds

real-time market data

real API connections

institutional-grade security

real wallet connections

unless actually implemented.

Use realistic adapters and demo states.

We will implement production infrastructure later.

43. QUALITY BAR

Do not create a generic SaaS dashboard.

Do not use a template-like landing page.

Do not create random cards everywhere.

Every screen should have a clear hierarchy.

Information density is welcome where useful.

Desktop terminal should feel like software designed for someone managing real capital.

Landing page should feel premium enough for a venture-backed fintech product.

The application should communicate:

CONTROL

INTELLIGENCE

DISCIPLINE

SPEED

TRUST

44. REQUIRED ROUTES

Create at minimum:

/

/login

/onboarding

/app

/markets

/terminal

/terminal/[symbol]

/portfolio

/risk

/journal

/journal/[trade]

/behavior

/analytics

/discover

/ai

/alerts

/automations

/connections

/settings

45. FIRST-RUN EXPERIENCE

When the application starts:

Landing

→ ENTER DEMO

→ cinematic but fast transition

→ Moneyset Command Center

Display:

"Moneyset Demo Environment"

Then populate the dashboard.

Create enough interactivity that I can genuinely explore the product:

navigation works

asset switching works

terminal tabs work

risk settings work

journal filters work

AI demo questions work

alerts can be dismissed

rules can be created

sidebar collapses

command palette works

responsive layouts work

46. FINAL PRODUCT MESSAGE

The user should understand Moneyset in approximately 10 seconds:

Traditional tools answer:

"What is the market doing?"

Moneyset additionally answers:

"What are YOU doing?"

"What risk are you taking?"

"Are you following your system?"

"What mistakes are you repeating?"

"What should you pay attention to before executing another trade?"

The core idea is:

MONEYSET

CONTROL THE TRADE BEFORE THE TRADE CONTROLS YOU.

Build this as a cohesive premium product, not a collection of disconnected screens.

Start by establishing:

design system

application shell

navigation

demo data architecture

Command Center

Terminal

Risk Center

Behavior Engine

Journal

Analytics

AI Copilot

onboarding

landing page

responsive/mobile refinement

Before considering the task finished, audit the complete application for:

visual consistency

information hierarchy

responsive behavior

empty states

loading states

error states

microinteractions

navigation

accessibility

performance

component reuse

demo-data honesty

professional trading-terminal credibility.

The result should look like the first serious version of a new fintech product category, not a generated website template.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/216537b1-fb99-4369-bede-6a776a451897).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
