import React from "react";
import {answerBlocks} from "./answer-blocks.mjs";
import {answerCitationParts} from "./shared/veto-ai-dialogue.ts";
export function AnswerBody({reply,ru,onEvidence}){
 const inline=text=>answerCitationParts({...reply,answer:text}).map((part,i)=>part.source===null?<React.Fragment key={i}>{part.text}</React.Fragment>:<button key={i} type="button" className="evidence-citation" aria-label={(ru?"Показать доказательство ":"Show evidence ")+part.source} onClick={()=>onEvidence(part.source)}>{part.source}</button>);
 return <div className="answer-paragraphs native-answer-body">{answerBlocks(reply.answer).map((b,i)=>{
  if(b.kind==="heading"){const Heading=b.level===1?"h2":b.level===2?"h3":"h4";return <Heading key={i}>{inline(b.text)}</Heading>}
  if(b.kind==="code")return <pre key={i}><code>{b.text}</code></pre>;
  if(b.kind==="list"){const List=b.ordered?"ol":"ul";return <List key={i} start={b.ordered?b.start:undefined}>{b.items.map((v,k)=><li key={k}>{inline(v)}</li>)}</List>}
  if(b.kind==="table")return <div key={i} className="answer-table-scroll" tabIndex={0} role="region" aria-label={ru?"Таблица исследования":"Research table"}><table><thead><tr>{b.columns.map((v,k)=><th key={k} scope="col">{inline(v)}</th>)}</tr></thead><tbody>{b.rows.map((row,k)=><tr key={k}>{row.map((v,j)=><td key={j}>{inline(v)}</td>)}</tr>)}</tbody></table></div>;
  return <p className="answer-text" key={i}>{inline(b.text)}</p>;
 })}</div>
}
