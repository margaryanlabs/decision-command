import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const ds=read("src/veto-design-system.css");
const token=name=>ds.match(new RegExp("--veto-ds-research-"+name+":\\s*([^;]+);"))?.[1]?.trim();
function contrast(a,b){
 const L=s=>{const rgb=s.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]};
 const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
test("shared research design tokens preserve contrast and bounded motion",()=>{
 assert.equal(token("accent"),"#681a2b");
 assert.equal(token("motion"),"160ms");assert.equal(token("touch"),"44px");
 assert.ok(contrast(token("accent"),token("on"))>=4.5);
 for(const bg of ["#0a0a0c","#151517","#19191c"]){
  assert.ok(contrast(token("focus-dark"),bg)>=3);
  assert.ok(contrast(token("line-dark"),bg)>=3);
 }
 for(const bg of ["#ffffff","#f5f7fb","#f7f7f8"]){
  assert.ok(contrast(token("focus-light"),bg)>=3);
  assert.ok(contrast(token("line-light"),bg)>=3);
 }
});
test("five research surfaces consume the existing design system with local-theme fallbacks",()=>{
 const surfaces=["src/components/ai/veto-ai-dialogue.css","src/components/charts/veto-intelligence-signature.css","src/components/charts/veto-eye-workspace.css","src/components/markets/veto-invest-filings.css","src/components/markets/veto-portfolio-what-if.css"];
 for(const path of surfaces){
  const css=read(path);
  for(const [name,value] of [["focus-dark","#efc9d1"],["focus-light","#681a2b"],["motion","160ms"]]){
   assert.ok(css.includes("var(--veto-ds-research-"+name+","+value+")"),path+" "+name);
  }
  assert.ok(css.includes("prefers-reduced-motion:reduce"));
  assert.ok(css.includes("focus-visible"));
 }
 const ledger=read("src/components/markets/veto-portfolio-ledger.css");
 assert.ok(ledger.includes("var(--veto-ds-research-panel-radius,12px)"));
 assert.ok(ledger.includes("var(--veto-ds-research-control-radius,9px)"));
 const root=read("src/routes/__root.tsx");
 assert.ok(root.includes('import vetoDesignSystemCss from "../veto-design-system.css?url"'));
 assert.ok(root.includes("href: vetoDesignSystemCss"));
 assert.ok(read(surfaces[0]).includes(".vai[data-theme=light]"));
 assert.ok(read(surfaces[1]).includes('.v10-workspace[data-theme="light"]'));
});

test("Portfolio Ledger, Invest history and EYE controls share explicit accessible theme bindings",()=>{
 const ledger=read("src/components/markets/veto-portfolio-ledger.css");
 const invest=read("src/components/markets/veto-invest-filings.css");
 const eye=read("src/components/charts/veto-eye-workspace.css");
 for(const [name,value] of [["focus-dark","#efc9d1"],["focus-light","#681a2b"],["line-dark","#787780"],["line-light","#827b83"],["motion","160ms"],["touch","44px"]])
  assert.ok(ledger.includes("var(--veto-ds-research-"+name+","+value+")"),name);
 assert.ok(ledger.includes('html[data-veto-appearance="light"] .veto-portfolio-ledger'));
 assert.ok(ledger.includes("outline:2px solid var(--ledger-focus)"));
 assert.ok(ledger.includes("prefers-reduced-motion:reduce"));
 assert.ok(ledger.includes("font-size:16px"));
 assert.ok(invest.includes(".veto-invest-history__table:focus-visible{outline:2px solid var(--qre-control-focus"));
 assert.ok(invest.includes('html[data-veto-appearance="light"] .veto-invest-history :is('));
 assert.ok(eye.includes("--eye-control-line:var(--veto-ds-research-line-dark,#787780)"));
 assert.ok(eye.includes("--eye-control-line:var(--veto-ds-research-line-light,#827b83)"));
 assert.ok(eye.includes("border-color:var(--eye-control-line)!important"));
 assert.ok(eye.includes("outline:2px solid var(--eye-focus)"));
 for(const bg of ["#000000","#0a0a0c","#151517","#19191c","#222225"]){
  assert.ok(contrast(token("focus-dark"),bg)>=3);
  assert.ok(contrast(token("line-dark"),bg)>=3);
 }
 for(const bg of ["#ffffff","#f5f5f6","#f5f7fb","#f7f7f8","#ededf0"]){
  assert.ok(contrast(token("focus-light"),bg)>=3);
  assert.ok(contrast(token("line-light"),bg)>=3);
 }
});

test("Financial feedback never displays an unrelated directory result or stale success after failure",()=>{
 const invest=read("src/routes/_shell.invest.tsx");
 const ledger=read("src/components/portfolio/portfolio-ledger.tsx");
 const start=invest.indexOf("  const cleanedQuery=query.trim();"),end=invest.indexOf("  useEffect",start);
 assert.ok(start>=0&&end>start);
 const project=new Function("query","directory",invest.slice(start,end)+";return {searchState,matches}");
 const ready={query:"NVDA",status:"ready",matches:[{symbol:"NVDA"}]};
 assert.equal(project("NVDA",ready).matches[0].symbol,"NVDA");
 assert.equal(project(" NVDA ",ready).searchState,"ready");
 assert.equal(project("TSLA",ready).searchState,"searching");
 assert.equal(project("TSLA",ready).matches.length,0);
 assert.equal(project("N",ready).searchState,"idle");
 assert.equal(project("N",ready).matches.length,0);
 assert.equal(project("NVDA",{...ready,status:"error"}).matches.length,0);
 assert.equal(project("NVDA",null).searchState,"searching");
 assert.ok(invest.includes("},12000);"));
 assert.ok(invest.includes("clearTimeout(timer);clearTimeout(timeout);controller.abort()"));
 assert.ok(invest.includes('.finally(()=>clearTimeout(timeout))'));
 for(const name of ["pending","unavailable","empty"])assert.ok(invest.includes('data-veto-feedback="'+name+'"'));
 assert.ok(ledger.includes('notice && !error && <p role="status" data-veto-feedback="notice"'));
 assert.ok(ledger.includes('role="alert" data-veto-feedback="error"'));
 for(const name of ["save","forgetSaved"]){
  const begin=ledger.indexOf("function "+name+"()");
  assert.ok(ledger.slice(begin,begin+150).includes('setNotice("");'));
 }
 assert.ok(ds.includes('html[data-veto-appearance="light"] :is(.veto-invest-filings,.veto-portfolio-ledger)'));
});
