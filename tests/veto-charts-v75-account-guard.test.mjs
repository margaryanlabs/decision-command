import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  VETO_EMAIL_OTP_RETRY_MS,VETO_MEMBER_WATCHLIST_LIMIT,
  normalizeVetoMemberEmail,otpRetrySeconds,watchlistPrecheck,
  VETO_EMAIL_OTP_LENGTH,isValidVetoEmailOtp,normalizeVetoEmailOtp,
  isVerifiedWatchlistMarket,
} from "../src/domain/veto-charts-v75-account-guard.ts";
import {FALLBACK_MARKETS} from "../src/domain/veto-market-catalog.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("email is normalized and invalid or unbounded values rejected",()=>{
  assert.equal(normalizeVetoMemberEmail("  Trader@Example.COM  "),"trader@example.com");
  for(const bad of ["", "n@d", "has space@example.com", "invalid@@example.com",
    "alice@example..com", "a".repeat(65)+"@example.com",
    "x".repeat(250)+"@example.com"]) {
    assert.equal(normalizeVetoMemberEmail(bad),null,bad.slice(0,50));
  }
});
test("60 second retry window never becomes negative",()=>{
  assert.equal(VETO_EMAIL_OTP_RETRY_MS,60_000);
  assert.equal(otpRetrySeconds(90_000,30_000),60);
  assert.equal(otpRetrySeconds(90_000,89_001),1);
  assert.equal(otpRetrySeconds(90_000,90_000),0);
  assert.equal(otpRetrySeconds(90_000,100_000),0);
  assert.equal(otpRetrySeconds(NaN,1),0);
});
test("favorites are bounded and duplicate markets do not consume quota",()=>{
  assert.equal(VETO_MEMBER_WATCHLIST_LIMIT,30);
  assert.equal(watchlistPrecheck("BTC",[]),"READY");
  assert.equal(watchlistPrecheck("BTC",["BTC"]),"ALREADY_SAVED");
  const full=Array.from({length:30},(_,i)=>"MKT"+i);
  assert.equal(watchlistPrecheck("MKT0",full),"ALREADY_SAVED");
  assert.equal(watchlistPrecheck("BTC",full),"LIMIT_REACHED");
  assert.equal(watchlistPrecheck("BTC/USDC",[]),"UNSUPPORTED_SYMBOL");
  assert.equal(watchlistPrecheck("@33",[]),"UNSUPPORTED_SYMBOL");
  assert.equal(watchlistPrecheck("../BTC",[]),"UNSUPPORTED_SYMBOL");
});
test("exchange source receipt is required, not just a matching ticker",()=>{
  assert.equal(isVerifiedWatchlistMarket("BTC",FALLBACK_MARKETS,false,false),false);
  assert.equal(isVerifiedWatchlistMarket("BTC",FALLBACK_MARKETS,true,false),true);
  assert.equal(isVerifiedWatchlistMarket("RANDOM",FALLBACK_MARKETS,true,true),false);
  const spot={coin:"DUMMY",base:"DUMMY",quote:"USDC",kind:"spot",
    venue:"Hyperliquid",label:"DUMMY / USDC"};
  assert.equal(isVerifiedWatchlistMarket("DUMMY",[spot],true,false),false);
  assert.equal(isVerifiedWatchlistMarket("DUMMY",[spot],false,true),true);
});
test("email verification accepts six- or eight-digit templates without truncation",()=>{
  assert.equal(VETO_EMAIL_OTP_LENGTH,8);
  assert.equal(normalizeVetoEmailOtp("9309 3928"),"93093928");
  assert.equal(normalizeVetoEmailOtp("930939281234"),"93093928");
  assert.equal(isValidVetoEmailOtp("93093928"),true);
  assert.equal(isValidVetoEmailOtp("930939"),true);
  assert.equal(isValidVetoEmailOtp("9309392"),false);
  assert.equal(isValidVetoEmailOtp("93093"),false);
  assert.equal(isValidVetoEmailOtp("930939281"),false);
  assert.equal(isValidVetoEmailOtp("abcdefgh"),false);
});
test("account routes OTP and watchlist writes through guards",()=>{
  const page=read("src/components/charts/veto-charts-account.tsx");
  assert.match(page,/normalizeVetoMemberEmail\(email\)/);
  assert.match(page,/otpRetrySeconds\(otpRetryAt,Date\.now\(\)\)/);
  assert.match(page,/VETO_EMAIL_OTP_RETRY_MS/);
  assert.match(page,/fetchChartMarkets\(controller\.signal\)/);
  assert.match(page,/isVerifiedWatchlistMarket\(next,catalog\.markets,catalog\.perpOk,catalog\.spotOk\)/);
  assert.match(page,/watchlistPrecheck\(next,member\.favorites\)/);
  const auth=read("src/lib/veto-account-auth-copy.ts");
   assert.match(page,/auth\.resendEmail/);
   assert.match(auth,/Отправить письмо повторно/);
  assert.match(page,/Каталог/iu);
  assert.match(page,/from\("vc_watchlist"\)\.insert\(/);
});
