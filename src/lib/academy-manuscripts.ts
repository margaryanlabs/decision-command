import ru1 from "../../education/book/ru/01-market-owes-you-nothing.md?raw";
import ru2 from "../../education/book/ru/02-how-education-sells.md?raw";
import ru3 from "../../education/book/ru/03-luck-versus-edge.md?raw";
import ru4 from "../../education/book/ru/04-leverage-and-small-accounts.md?raw";
import ru5 from "../../education/book/ru/05-why-the-crowd-arrives-late.md?raw";
import ru6 from "../../education/book/ru/06-the-right-not-to-trade.md?raw";
import en1 from "../../education/book/en/01-market-owes-you-nothing.md?raw";
import en2 from "../../education/book/en/02-how-education-sells.md?raw";
import en3 from "../../education/book/en/03-luck-versus-edge.md?raw";
import en4 from "../../education/book/en/04-leverage-and-small-accounts.md?raw";
import en5 from "../../education/book/en/05-why-the-crowd-arrives-late.md?raw";
import en6 from "../../education/book/en/06-the-right-not-to-trade.md?raw";
import hy1 from "../../education/book/hy/01-market-owes-you-nothing.md?raw";
import hy2 from "../../education/book/hy/02-how-education-sells.md?raw";
import hy3 from "../../education/book/hy/03-luck-versus-edge.md?raw";
import hy4 from "../../education/book/hy/04-leverage-and-small-accounts.md?raw";
import hy5 from "../../education/book/hy/05-why-the-crowd-arrives-late.md?raw";
import hy6 from "../../education/book/hy/06-the-right-not-to-trade.md?raw";

export type BookLanguage = "ru" | "en" | "hy";
export const VOLUME_ONE = [
  {
    id:"01", slug:"01-market-owes-you-nothing",
    title:{ru:"Рынок тебе ничего не должен",en:"The Market Owes You Nothing",hy:"Շուկան քեզ ոչինչ պարտք չէ"},
    sources:["SEC","CFTC-RISK","BIS-1049"],
  },
  {
    id:"02",slug:"02-how-education-sells",
    title:{ru:"Индустрия, продающая уверенность",en:"The Industry That Sells Certainty",hy:"Վստահություն վաճառող արդյունաբերությունը"},
    sources:["SEC","CFTC-FRAUD"],
  },
  {
    id:"03",slug:"03-luck-versus-edge",
    title:{ru:"Когда прибыль — случайность",en:"When Profit Is Just Luck",hy:"Երբ շահույթը պարզապես պատահականություն է"},
    sources:[],
  },
  {
    id:"04",slug:"04-leverage-and-small-accounts",
    title:{ru:"Плечо не создаёт капитал",en:"Leverage Does Not Create Capital",hy:"Ֆինանսական լծակը կապիտալ չի ստեղծում"},
    sources:["CFTC-RISK","SEC-MARGIN"],
  },
  {
    id:"05",slug:"05-why-the-crowd-arrives-late",
    title:{ru:"Почему толпа приходит поздно",en:"Why the Crowd Arrives Late",hy:"Ինչու են շատերը շուկա մտնում ուշացած"},
    sources:["BIS-1049","BIS-69"],
  },
  {
    id:"06",slug:"06-the-right-not-to-trade",
    title:{ru:"Право ничего не делать",en:"The Right Not to Trade",hy:"Չառևտրելու իրավունքը"},
    sources:["CFTC-RISK","SEC-CRYPTO"],
  },
] as const;

export type ChapterId = typeof VOLUME_ONE[number]["id"];
export const CHAPTER_TEXT: Record<BookLanguage,Record<ChapterId,string>> = {
  ru:{ "01":ru1, "02":ru2, "03":ru3, "04":ru4, "05":ru5, "06":ru6 },
  en:{ "01":en1, "02":en2, "03":en3, "04":en4, "05":en5, "06":en6 },
  hy:{ "01":hy1, "02":hy2, "03":hy3, "04":hy4, "05":hy5, "06":hy6 },
};

export const ACADEMY_SOURCES:Record<string,{title:string,url:string}> = {
  "SEC":{ title:"SEC / Trading Seminar Fraud",url:"https://www.sec.gov/files/investor/alerts/tradingseminars.htm" },
  "CFTC-RISK":{ title:"CFTC / Virtual Currency Trading Risks",url:"https://www.cftc.gov/LearnAndProtect/AdvisoriesAndArticles/understand_risks_of_virtual_currency.html" },
  "CFTC-FRAUD":{ title:"CFTC / Digital Asset Frauds",url:"https://www.cftc.gov/LearnAndProtect/digitalassetfrauds" },
  "BIS-1049":{ title:"BIS / Working Paper 1049 (2022)",url:"https://www.bis.org/publications/working-paper-1049-crypto-trading-and-bitcoin-prices-evidence-new-database-retail-adoption" },
  "BIS-69":{ title:"BIS / Bulletin 69 (2023)",url:"https://www.bis.org/publications/bulletin-69-crypto-shocks-and-retail-losses" },
  "SEC-MARGIN":{ title:"SEC / Understanding Margin Accounts",url:"https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins-29" },
  "SEC-CRYPTO":{ title:"SEC / Bitcoin and Ether ETP Risks",url:"https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/ETPBulletinSeptember2024" },
};
