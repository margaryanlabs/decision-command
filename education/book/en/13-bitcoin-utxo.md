# Chapter 13. Inside Bitcoin: You Spend Outputs, Not Coins Sitting in a Wallet

## A wallet balance is an abstraction

A Bitcoin wallet displays a balance, but the protocol does not keep a single account balance under your name. Instead, a wallet tracks the **unspent transaction outputs**, or UTXOs, that it can spend by satisfying certain conditions. The Bitcoin Developer Guide describes transaction inputs, outputs and the rules that connect them [BTC-TRANSACTIONS].

Think of a UTXO as a spendable output with a defined amount. An ordinary transaction uses one or more previously unspent outputs as inputs and creates new outputs. Bitcoin does not literally split an existing output in half; the old output is spent and any change is represented by a new output.

## Worked example: inputs, receiver, change and fee

Suppose your available UTXOs are 0.04 BTC and 0.06 BTC. You wish to pay 0.07 BTC and the simplified example assumes a fee of 0.0001 BTC.

**Inputs:** 0.04 + 0.06 = 0.10 BTC.

**Recipient output:** 0.07 BTC.

**Change output:** 0.0299 BTC.

**Fee:** 0.0001 BTC.

The equation is **inputs = outputs + fee**. A real wallet must estimate fees based on transaction virtual size and an appropriate fee rate. The selected inputs and output scripts affect transaction weight; this example is not a recommendation to use any specific fee.

## Keys, signatures and control

A private key is secret material used for cryptographic authorisation, not an address to publish or a payment instruction. A public address is a destination representation. Seed phrases in compatible wallets can derive keys; disclosing one may compromise control of assets.

A correctly signed transaction is not the same as a financially sensible one. A user can authorise a payment to a scammer, to the wrong address or on a mistaken premise.

## Confirmation is not a magical warranty

A transaction broadcast to the Bitcoin network may remain unconfirmed. Inclusion in a block provides confirmation, and additional blocks generally increase the cost of altering the accepted history. The Bitcoin payment-processing guide explicitly warns against treating unconfirmed payments as universally safe [BTC-PAYMENT].

Blockchain settlement and settlement inside a custodial exchange are different processes. A transaction hash alone does not prove that a centralised service has credited a customer account.

## Proof of Work is not a price forecast

Bitcoin's proof-of-work consensus and protocol issuance schedule explain how blocks and newly issued BTC fit into the system. They do **not** guarantee tomorrow's price. Scarcity rules do not remove demand uncertainty, market concentration, exchange liquidity or financial risk.

On-chain metrics also need careful interpretation. One address may be part of an exchange's own custody infrastructure. A large transfer does not prove that someone sold BTC on a market.

## Practice

You control two UTXOs of 70,000 and 50,000 satoshis. If the recipient gets 90,000 and the teaching fee is 2,000, the change is **28,000 satoshis**. Explain why it is a new output.

Then ask what evidence is needed to distinguish an exchange's internal wallet transfer from a customer deposit or market sale.

## Conclusion

Understanding Bitcoin means understanding spending conditions, UTXOs, signatures, fees and confirmation. None of these mechanics constitutes a promise of price appreciation.

**Sources:** [BTC-TRANSACTIONS], [BTC-BLOCKCHAIN], [BTC-PAYMENT]. Editorial adaptation; shorter than the Russian research draft.
