# VETO ACADEMY · FOUNDATION LESSON 004
## The Mechanics of Crypto: Bitcoin UTXOs, Ethereum Gas and Stablecoin Claims

**Status:** editorial educational beta. No investment licence, no trading certification, no guarantee of profit. Reading materials for RU / EN / HY are available as unfinished editorial drafts.

### Intended learning outcomes
The student should be able to:
1. Explain why a Bitcoin wallet balance is the aggregate of spendable UTXOs and not a conventional bank account.
2. Reconstruct a hypothetical Bitcoin transaction where selected inputs equal recipient output + change + fee.
3. Explain blockchain confirmations, key control and the difference between exchange bookkeeping and on-chain settlement.
4. Compute Ethereum gas fees from gas used and effective gas price in gwei, and identify base fee and priority fee.
5. Explain ERC-20 allowances, administrative controls and risks in delegating token spending permissions.
6. Distinguish issuer redemption, exchange sale, self-custody and custodial claims for a stablecoin.
7. Calculate token market capitalisation and FDV while rejecting claims that both amounts are readily withdrawable liquidity.

### Reading path
- Chapter 13: Bitcoin and UTXOs. Complete input/output arithmetic and discuss proof of ownership versus identity.
- Chapter 14: Ethereum, gas and contract permissions. Distinguish protocol validity from economic outcome.
- Chapter 15: Stablecoins and custody. Read Circle legal terms and reserve disclosures as a *specific issuer example*, not universal stablecoin law.

### Crypto Lab 004 — exercises
**UTXO:** two inputs of 70,000 and 50,000 satoshis, recipient 90,000, hypothetical miner fee 2,000. Expected new change output: 28,000 satoshis. If recipient + fee exceeds inputs, show insufficiency and no negative UTXO.

**Ethereum:** 45,000 gas units, 20 gwei base fee and 5 gwei priority fee. Cost: 45,000 × 25 × 10^-9 = 0.001125 ETH. Base burned: 0.0009 ETH. Priority component: 0.000225 ETH. This is not a live fee quotation; excludes other transaction types, L2 and blob fees.

**Tokenomics:** 1,000,000 circulating units, 5,000,000 assumed fully diluted units, $2 hypothetical last price. Capitalisation: $2 million. Illustrative FDV: $10 million. Neither figure states how much could be obtained by liquidating the total supply.

### No-trade exercise
A marketing post claims: “Supply limited, every transaction burns fees, and reserves are published. Therefore this token is guaranteed to double.”

Mark each premise as an empirical claim, a protocol rule or an unsupported price prediction. List evidence needed for issuer redemption, actual liquidity, dilution, validator incentives and legal restrictions.

### Assessment quality checks
- Correct numerical conservation and units.
- Clear separation of technical mechanics and expected financial returns.
- Explicit identification of custody and contract risks.
- Ability to quote limitations from primary sources, not just marketing copy.

### Safety constraints
This lesson and Crypto Lab 004 **never** ask for wallet seed phrases, connect exchange accounts, sign messages, broadcast transactions or deliver personalised financial advice. No speculative prediction should be presented as mathematically certain.

### Sources
[BTC-TRANSACTIONS], [BTC-BLOCKCHAIN], [BTC-PAYMENT], [ETH-ACCOUNTS], [ETH-GAS], [ETH-POS], [ETH-ERC20], [CIRCLE-TERMS], [CIRCLE-TRANSPARENCY]. See source-register.md for exact URLs and claim boundaries.

### Editorial next
Full-length protocol comparisons, smart contract attack taxonomy, bridge risks, token distribution and unlocking research, market microstructure and on-chain misattribution should follow. The Russian manuscript is the canonical research draft; EN/HY are shorter editorial adaptations. Human native-language review is required before calling this a finished book.
