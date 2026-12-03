// One current opening attempt per stream. A retired attempt may still settle,
// but it cannot publish, finish a replacement, or block a new connection.
export function createMarketOpenEpoch(){
 let current=null;
 return {
  begin(){if(current!==null)return null;current={};return current;},
  isCurrent(token){return token!==null&&current===token;},
  finish(token){if(current===token)current=null;},
  retire(){current=null;},
 };
}
