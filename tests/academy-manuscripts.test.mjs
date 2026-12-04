import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const chapters=[
  "01-market-owes-you-nothing",
  "02-how-education-sells",
  "03-luck-versus-edge",
  "04-leverage-and-small-accounts",
  "05-why-the-crowd-arrives-late",
  "06-the-right-not-to-trade",
  "07-what-is-money",
  "08-how-banks-create-deposits",
  "09-inflation-rates-and-market-myths",
  "10-sovereign-debt",
  "11-bonds-duration",
  "12-global-dollar-liquidity",
  "13-bitcoin-utxo",
  "14-ethereum-execution",
  "15-stablecoins-and-custody",
  "16-orderbook-and-execution",
  "17-liquidity-makers",
  "18-perpetuals-margin-liquidation",
  "19-indicators-are-transforms",
  "20-backtesting-without-self-deception",
  "21-edge-and-out-of-sample",
  "22-expectancy-drawdowns",
  "23-position-sizing-ruin",
  "24-monte-carlo-tail-risk",
  "25-fomo-and-reference-points",
  "26-loss-aversion-disposition",
  "27-sunk-cost-overtrading",
  "28-where-data-comes-from",
  "29-walk-forward-protocol",
  "30-regime-stress-and-uncertainty",
  "31-the-night-liquidity-vanished",
  "32-other-peoples-money",
  "33-the-day-you-did-not-trade",
];

for(const locale of ["ru","en","hy"]){
  test(`${locale} has all thirty-three draft chapters`,()=>{
    for(const slug of chapters){
      const body=readFileSync(resolve(`education/book/${locale}/${slug}.md`),"utf8");
      assert.ok(body.startsWith("# "),"chapter needs a heading: "+slug);
      assert.ok(body.length>650,"chapter too short: "+slug);
      assert.ok(body.includes("## "),"chapter needs structured sections: "+slug);
      assert.ok(!body.includes("TODO: paste translation"),"chapter has a placeholder: "+slug);
    }
  });
}

test("founder prologue and two new chapters exist in every language",()=>{
  const additions=["00-founder-preface","34-from-indicators-to-evidence","35-the-right-to-wait"];
  for(const locale of ["ru","en","hy"]) for(const slug of additions){
    const body=readFileSync(resolve(`education/book/${locale}/${slug}.md`),"utf8");
    assert.ok(body.startsWith("# "),"missing heading: "+locale+"/"+slug);
    assert.ok(body.length>1200,"new book draft too short: "+locale+"/"+slug);
    assert.ok(body.includes("## "),"missing sections: "+locale+"/"+slug);
    assert.ok(!body.includes("TODO"),"no placeholder prose allowed");
  }
  const index=readFileSync(resolve("src/lib/academy-manuscripts.ts"),"utf8");
  for(const id of ["00","34","35"]){
    assert.ok(index.includes(`id:"${id}"`),"missing reader chapter "+id);
    for(const locale of ["ru","en","hy"])
      assert.ok(index.includes(`"${id}":${locale}${Number(id)}`) || (id==="00" && index.includes(`"00":${locale}0`)),
        "unmapped manuscript "+locale+"/"+id);
  }
});

test("chapter 01 opens as a book, not a course promotion",()=>{
  const openings={
    ru:["Ты был прав. И всё равно потерял","курс"],
    en:["You were right. You still lost","course"],
    hy:["Դու ճիշտ էիր։ Եվ միևնույն է՝ կորցրեցիր","դասընթաց"],
  };
  for(const [locale,[hook,courseWord]] of Object.entries(openings)){
    const body=readFileSync(resolve(`education/book/${locale}/01-market-owes-you-nothing.md`),"utf8");
    assert.ok(body.includes(hook),`missing literary hook: ${locale}`);
    assert.ok(!body.slice(0,900).toLowerCase().includes(courseWord),`course pitch returned to opening: ${locale}`);
    assert.ok(!/^## (Задания|Exercises|Առաջադրանքներ)/m.test(body),`chapter must read as a book: ${locale}`);
  }
});

test("literary arc keeps chapter 02/03 and new Part X consistent across locales",()=>{
  for(const locale of ["ru","en","hy"]){
    for(const slug of ["02-how-education-sells","03-luck-versus-edge","31-the-night-liquidity-vanished","32-other-peoples-money","33-the-day-you-did-not-trade"]){
      const text=readFileSync(resolve(`education/book/${locale}/${slug}.md`),"utf8");
      assert.ok(text.length>2400,`literary manuscript unexpectedly shortened: ${locale}/${slug}`);
      assert.ok(!/^## (Задания|Exercises|Առաջադրանքներ)/m.test(text),`literary scene became a worksheet: ${locale}/${slug}`);
    }
  }
  const catalogue=readFileSync(resolve("src/lib/academy-manuscripts.ts"),"utf8");
  const reader=readFileSync(resolve("src/routes/academy.book.tsx"),"utf8");
  const progress=readFileSync(resolve("src/lib/academy-reading-progress.ts"),"utf8");
  for(const id of ["31","32","33"]){
    assert.ok(catalogue.includes(`id:"${id}",part:10`),`missing Part X entry ${id}`);
    for(const lang of ["ru","en","hy"]) assert.ok(catalogue.includes(`"${id}":${lang}${id}`),`missing text lookup: ${lang}/${id}`);
  }
  assert.ok(reader.includes('part10:"X / ЦЕНА ВЫБОРА"'),"reader missing Part X title");
  assert.ok(progress.includes("3[0-3]"),"reader progress storage excludes Part X");
});

test("research source register records methodological limitations",()=>{
  const text=readFileSync(resolve("education/research/source-register.md"),"utf8");
  for(const key of ["BIS-1049","BIS-69","SEC-MARGIN","CFTC-RISK","SEC","CFTC-FRAUD"]) assert.ok(text.includes(key));
  assert.ok(text.includes("95"));
  assert.ok(text.includes("2015"));
  for(const key of ["BOE-INTRO","BOE-CREATION","FED-MONEY","FED-CBDC","IMF-INFLATION","FED-POLICY","NYFED-POLICY","TREASURY-TYPES","TREASURY-PRICING","TREASURY-DEBT","SEC-BONDS","BIS-GLI","BIS-GLI-2026Q1","NYFED-REPO","BTC-TRANSACTIONS","BTC-BLOCKCHAIN","BTC-PAYMENT","ETH-ACCOUNTS","ETH-GAS","ETH-POS","ETH-ERC20","CIRCLE-TERMS","CIRCLE-TRANSPARENCY","COINBASE-BOOK","COINBASE-WS","COINBASE-ORDERS","CFTC-SPOOF","CFTC-MARGIN","DERIBIT-FUNDING","DERIBIT-LINEAR","CFA-TECH","CMT-MACD","STW-1999","WHITE-2000","BAILEY-2014","PARDO-WFA","SEC-DAY-RISK","CFA-PORTFOLIO-MATH","CFA-RISK-MEASURES","KELLY-1956","SEC-MARGIN-ACCOUNT","KT-1979","ODEAN-1998","BARBER-ODEAN-2000","THALER-1980"]) assert.ok(text.includes(key));
});
