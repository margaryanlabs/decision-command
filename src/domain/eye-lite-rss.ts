import { eyeTopic, type EyeHeadline } from "./eye-lite-context.ts";

/** Fallback headline-only RSS. Publishers keep articles; VETO shows links and source time. */
export type EyeRssSource="COINDESK"|"BBC_BUSINESS"|"FEDERAL_RESERVE"|"FORKLOG"|"CBR_PRESS"|"VEDOMOSTI_GLOBAL"|"VEDOMOSTI_MARKETS"|"BLS_CPI"|"BLS_EMPLOYMENT"|"BLS_PPI";
const provenance:Record<EyeRssSource,{source:string;hosts:string[]}>={
  COINDESK:{source:"CoinDesk",hosts:["www.coindesk.com","coindesk.com"]},
  BBC_BUSINESS:{source:"BBC Business",hosts:["www.bbc.co.uk","bbc.co.uk","www.bbc.com","bbc.com"]},
  FEDERAL_RESERVE:{source:"Federal Reserve",hosts:["www.federalreserve.gov"]},
  FORKLOG:{source:"ForkLog",hosts:["forklog.com","www.forklog.com"]},
  CBR_PRESS:{source:"Банк России",hosts:["cbr.ru","www.cbr.ru"]},
  VEDOMOSTI_GLOBAL:{source:"Ведомости · Мировая экономика",hosts:["www.vedomosti.ru","vedomosti.ru"]},
  VEDOMOSTI_MARKETS:{source:"Ведомости · Финансовые рынки",hosts:["www.vedomosti.ru","vedomosti.ru"]},
  BLS_CPI:{source:"US Bureau of Labor Statistics · CPI",hosts:["www.bls.gov","bls.gov"]},
  BLS_EMPLOYMENT:{source:"US Bureau of Labor Statistics · Employment",hosts:["www.bls.gov","bls.gov"]},
  BLS_PPI:{source:"US Bureau of Labor Statistics · PPI",hosts:["www.bls.gov","bls.gov"]},
};
const decode=(text:string)=>text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
  .replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/gi,(_,code:string)=>{
    if(code.startsWith("#")){
      const number=code[1]?.toLowerCase()==="x"?parseInt(code.slice(2),16):parseInt(code.slice(1),10);
      return Number.isFinite(number)&&number>0&&number<=0x10ffff?String.fromCodePoint(number):"";
    }
    const table:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
    return table[code.toLowerCase()]??"";
  }).replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
const tag=(content:string,name:string)=>{
  const m=content.match(new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+name+">","i"));
  return decode(m?.[1]??"");
};
export function normalizeEyeRss(xml:string,source:EyeRssSource,now:number):EyeHeadline[]{
  if(!xml||typeof xml!=="string"||xml.length>600_000||!/<(?:rss|rdf:RDF)\b/i.test(xml))return [];
  const entries=[...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0,70);
  const out:EyeHeadline[]=[],seen=new Set<string>();
  for(const [,item] of entries){
    if(!item)continue;
    const title=tag(item,"title").slice(0,210),link=tag(item,"link"),when=tag(item,"pubDate")||tag(item,"dc:date");
    const publishedAt=Date.parse(when);
    if(!title||!Number.isFinite(publishedAt)||publishedAt>now+300_000||now-publishedAt>7*86400000)continue;
    let safe="";
    try{
      const u=new URL(link);
      if(u.protocol!=="https:"||u.username||u.password||!provenance[source].hosts.includes(u.hostname))continue;
      safe=u.toString();
    }catch{continue;}
    if(seen.has(safe))continue;
    seen.add(safe);
    const {topic,assets}=eyeTopic(title);
    out.push({id:safe,url:safe,title,source:provenance[source].source,
      publishedAt,timestampBasis:"PUBLISHER_PUBLISHED",topic,assets,language:(["FORKLOG","CBR_PRESS","VEDOMOSTI_GLOBAL","VEDOMOSTI_MARKETS"] as string[]).includes(source)?"Russian":"English"});
    if(out.length>=20)break;
  }
  return out.sort((a,b)=>b.publishedAt-a.publishedAt);
}
