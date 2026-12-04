// Presentation only: existing admitted rows, no push permission or server mutation.
export const ACTIVITY_CATEGORIES=Object.freeze(['observer','watch','research','eye']);
export function activityOverview(rows,{inboxEnabled,verified}){
 const counts=Object.fromEntries(ACTIVITY_CATEGORIES.map(k=>[k,0]));
 if(Array.isArray(rows))for(const r of rows)if(r&&Object.hasOwn(counts,r.kind))counts[r.kind]++;
 return {counts,inbox:inboxEnabled===true?(verified===true?'READ_ONLY':'SIGN_IN_REQUIRED'):'NOT_ENABLED',push:'NOT_CONNECTED',commercial:'NOT_CONNECTED',memory:'READ_SEPARATELY',security:'NOT_CONNECTED'};
}
export function inboxPageSummary(page){
 if(!page||!Array.isArray(page.rows)||page.rows.length>25||typeof page.hasOlder!=='boolean'||page.rows.some(r=>!r||!(r.readAt===null||typeof r.readAt==='string')))return null;
 return {visible:page.rows.length,unread:page.rows.filter(r=>r.readAt===null).length,hasOlder:page.hasOlder};
}
// Only an existing native Observer receipt can open its known Hyperliquid market.
// Timeframe is displayed as historical evidence, not silently applied to a different chart.
export function observerChartTarget(row){
 return row?.kind==='observer'&&row.source==='Hyperliquid PERP'&&['BTC','ETH','SOL'].includes(row.symbol)?{coin:row.symbol}:null;
}
export function notificationReadState(result){
 return ['signed-out','restricted','busy','cancelled','superseded','unavailable'].includes(result?.state)?result.state:'unavailable';
}

export const MAX_INBOX_CURSOR_DEPTH=40;
export function admittedInboxPage(page,unread,stack){
 if(typeof unread!=='boolean'||!Array.isArray(stack)||stack.length>MAX_INBOX_CURSOR_DEPTH||!inboxPageSummary(page)||unread&&page.rows.some(r=>r.readAt!==null))return null;
 if(page.hasOlder&&page.rows.length!==25)return null;
 const ids=new Set();for(const c of stack){if(!c||typeof c.id!=='string'||!c.id||c.id.length>128||!Number.isSafeInteger(c.close)||c.close<=0||ids.has(c.id))return null;ids.add(c.id)}
 const last=stack.at(-1);
 if(page.rows.some(r=>!r||typeof r.id!=='string'||!r.id||!Number.isSafeInteger(r.close)||r.close<=0||ids.has(r.id)||last&&r.close>last.close))return null;
 return page;
}
export function scopedInboxPage(entry,epoch,admitted){return admitted===true&&Number.isSafeInteger(epoch)&&entry?.epoch===epoch?entry.page:null}
export function olderInboxCursor(page,stack){
 if(!Array.isArray(stack)||stack.length>=MAX_INBOX_CURSOR_DEPTH||!page?.hasOlder||!Array.isArray(page.rows)||!page.rows.length)return null;
 const r=page.rows.at(-1);if(typeof r.id!=='string'||!Number.isSafeInteger(r.close)||stack.some(c=>c.id===r.id))return null;
 return [...stack,{close:r.close,id:r.id}];
}
