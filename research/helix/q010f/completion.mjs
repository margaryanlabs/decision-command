// Final transport gate: local timing only, not source authentication.
export function completionReason(cause,{started,ended,durationMs,depthOpened,tradeOpened,lastDepth,lastTrade}={}){
 if(cause!=='DURATION_LIMIT')return cause;
 const clock=x=>Number.isSafeInteger(x)&&x>0;
 if(!clock(started)||!clock(ended)||!Number.isSafeInteger(durationMs)||durationMs<1000||durationMs>300000||ended-started<durationMs||ended-started>durationMs+1000)return 'CAPTURE_CLOCK_VETO';
 if(depthOpened!==true||tradeOpened!==true)return 'INCOMPLETE_TRANSPORT';
 if(![lastDepth,lastTrade].every(t=>clock(t)&&t>=started&&t<=ended&&ended-t<=10000))return 'TERMINAL_STREAM_STALE';
 return cause;
}
