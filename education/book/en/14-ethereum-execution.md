# Chapter 14. Ethereum: Execution, Gas, Validators and Economic Risk

## Ethereum is a programmable state machine

Ethereum has accounts, ETH balances, executable smart-contract code and contract storage. A transaction can transfer ETH, invoke an application or authorise another contract to act.

Unlike Bitcoin's UTXO model, Ethereum uses an account-based model. Do not project Bitcoin's concept of a change output onto an Ethereum contract interaction.

A technically successful transaction does not guarantee a financially favourable result.

## Gas measures execution resources

Ethereum uses **gas** as an accounting unit for execution. Since the EIP-1559 fee mechanism, transaction pricing involves a network **base fee** and a **priority fee** component. The base fee is burned while the priority component compensates the relevant block proposer [ETH-GAS].

As a simplified arithmetic example, a transaction that uses 50,000 gas at an effective price of 20 gwei per gas spends **0.001 ETH**. This is not a current quote or a promise that an actual swap will cost that amount.

A reverted contract interaction may still consume gas. A successful swap may still have a poor economic result due to price impact or slippage.

## Proof of Stake is not guaranteed yield

Ethereum switched to proof-of-stake in 2022. Validators stake ETH and follow consensus responsibilities. Dishonest behaviour or failures can result in penalties [ETH-POS].

Staking rewards are denominated in ETH and depend on protocol and operating conditions. They are not guaranteed dollar income. Liquid staking can also add smart-contract and intermediary dependencies.

## ERC-20 and permissions

ERC-20 defines common token functions such as balanceOf, transfer, totalSupply, approve, allowance and transferFrom [ETH-ERC20]. It does not automatically prevent a token issuer from having privileged controls, upgradeability or the ability to mint under conditions defined by its contract.

An **allowance** can let another contract spend tokens from your account. It is not the same as an immediate transfer, but excessive permissions can be dangerous. Check the correct chain, verified token contract, intended spender and allowance size before granting permission.

## Scaling, bridges and the limits of statistics

Layer-2 networks and token bridges can reduce some usage costs but introduce different assumptions around data availability, bridge contracts, control and withdrawal.

Network activity is not equivalent to investment value. Gas use, transaction counts and token burns have economic relevance but cannot be converted into a guaranteed ETH price target.

## Practice

Calculate the fee for 45,000 gas at 25 gwei: **0.001125 ETH**. Explain gas used versus gas limit and why a successful on-chain execution might still be financially harmful.

## Conclusion

Ethereum's technological architecture matters for execution and security; it is not a trading oracle.

**Sources:** [ETH-ACCOUNTS], [ETH-GAS], [ETH-POS], [ETH-ERC20]. Editorial adaptation; technical review required.
