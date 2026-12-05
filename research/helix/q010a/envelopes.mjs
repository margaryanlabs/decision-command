// Normalize distinct connector envelopes. No data synthesis.
export function unwrapBook(r){const b=r?.structuredContent?.result??r?.structuredContent;if(!b||!Array.isArray(b.bids)||!Array.isArray(b.asks)||!Number.isSafeInteger(b.lastUpdateId)||!Number.isSafeInteger(b.E)||!Number.isSafeInteger(b.T)||b.T<=0||b.T>b.E)throw Error("INVALID_BOOK_ENVELOPE");return b;}
export function unwrapTrades(r){const a=r?.structuredContent?.result??r?.structuredContent;if(!Array.isArray(a)||!a.length)throw Error("INVALID_TRADES_ENVELOPE");return a;}
