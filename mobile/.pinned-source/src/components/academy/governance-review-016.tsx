import {useCallback,useEffect,useState} from "react";
import {ClipboardCopy,Lock,MessageSquareWarning,ShieldAlert,ShieldCheck,UserRoundCheck} from "lucide-react";
import {supabase} from "@/lib/supabase";
import type {AcademyLanguage} from "@/lib/academy-language";
import type {ReviewVaultRow} from "@/domain/education/review-vault-015";
import {
 REVIEW_REQUESTS_TABLE,REVIEW_RESPONSES_TABLE,REVIEW_DISPOSITIONS,
 makeReviewInvitation,makeReviewResponse,parseReviewInvitations,parseReviewResponses,
 type ReviewRequest,type ReviewResponse,type ReviewDisposition,
} from "@/domain/education/review-governance-016";

const LABELS={
 ru:{
  pre:"06 / SCIENTIFIC GOVERNANCE · 016",head:"РЕЦЕНЗИИ БЕЗ ЛОЖНОЙ СЕРТИФИКАЦИИ",
  intro:"Владелец квитанции может адресно пригласить другой аккаунт VETO проверить только её ограниченные метаданные. Другой пользователь может оставить одно неизменяемое заключение. Ни приглашение, ни его ответ НЕ являются научной рецензией.",
  scope:"Другой аккаунт ≠ доказанно независимый рецензент. Мы не устанавливаем квалификацию и личность проверяющего. Без исходных файлов невозможно независимо повторить вычисления и удостоверить происхождение рыночных данных. Система никогда не выдаёт VALIDATED или разрешение торговать.",
  id:"Мой VETO ID для получения приглашений",copy:"Скопировать ID",
  invitation:"ПРИГЛАСИТЬ ПРОВЕРЯЮЩЕГО",choose:"Выберите частную квитанцию",member:"UUID VETO-аккаунта проверяющего",
  memberHint:"Проверяющий должен сообщить вам UUID своего аккаунта. E-mail не ищем и не показываем. Нельзя назначить самого себя.",
  invite:"Отправить приглашение",sent:"Приглашение сохранено. Получатель увидит его после входа в VETO.",
  duplicate:"Этот аккаунт уже приглашён на данную квитанцию.",
  outgoing:"ОТПРАВЛЕННЫЕ ПРИГЛАШЕНИЯ",incoming:"ПОЛУЧЕННЫЕ ПРИГЛАШЕНИЯ",
  emptyOut:"Пока нет отправленных приглашений.",emptyIn:"Пока нет полученных приглашений.",
  response:"ОТВЕТ ПРОВЕРЯЮЩЕГО",decision:"Тип заключения",note:"Краткое замечание (до 1200 символов)",send:"Зафиксировать единственный ответ",saved:"Замечание записано. Клиент не может его изменять или удалять.",
  refresh:"Обновить записи",none:"Заключения ещё нет.",submitted:"ЗАКЛЮЧЕНИЕ СОХРАНЕНО",created:"Дата",
  evidence:"Отпечаток квитанции",reviewer:"Аккаунт проверяющего",error:"Операция отклонена",
  verdicts:["Отказался оценивать","Недостаточно доказательств","Ограничения методики отмечены","Метаданные изучены — НЕ подтверждены"],
 },
 en:{
  pre:"06 / SCIENTIFIC GOVERNANCE · 016",head:"REVIEW WITHOUT FALSE SCIENTIFIC CERTIFICATION",
  intro:"An owner can invite another named VETO account to inspect a receipt's limited metadata. That account can append exactly one non-editable opinion. Neither request nor opinion is independent scientific peer review.",
  scope:"A different login does NOT establish reviewer identity, expertise, or independence. No source datasets are shared: original calculations, provenance, blind holdout and trading results cannot be independently verified. No VALIDATED or trading-approved disposition exists.",
  id:"My VETO account ID (for receiving invitations)",copy:"Copy ID",
  invitation:"INVITE ACCOUNT REVIEWER",choose:"Choose your private receipt",member:"Reviewer's VETO account UUID",
  memberHint:"The reviewer provides their account UUID. We do not search or expose personal email. You cannot invite yourself.",
  invite:"Invite reviewer",sent:"Invitation saved. The receiver can see it after signing into VETO.",
  duplicate:"That account has already been invited for this receipt.",
  outgoing:"INVITATIONS SENT",incoming:"INVITATIONS RECEIVED",
  emptyOut:"No outgoing invitations.",emptyIn:"No incoming invitations.",
  response:"REVIEWER RESPONSE",decision:"Disposition",note:"Comment (up to 1,200 characters)",send:"Append my one response",saved:"Opinion recorded. Browser accounts cannot edit or delete it.",
  refresh:"Refresh governance",none:"No opinion yet.",submitted:"OPINION RECORDED",created:"Date",
  evidence:"Receipt fingerprint",reviewer:"Review account",error:"Operation rejected",
  verdicts:["Decline","Insufficient evidence","Method limitations identified","Metadata read — NOT verified"],
 },
 hy:{
  pre:"06 / ԳԻՏԱԿԱՆ ԿԱՌԱՎԱՐՈՒՄ · 016",head:"ԳՐԱԽՈՍՈՒՄ՝ ԱՌԱՆՑ ԿԵՂԾ ՀԱՍՏԱՏՄԱՆ",
  intro:"Հաշվետվության սեփականատերը կարող է հրավիրել VETO-ի մեկ այլ հաշիվ՝ սահմանափակ մետատվյալները դիտելու։ Հրավիրված հաշիվը կարող է թողնել մեկ անփոփոխ եզրակացություն։ Սա անկախ գիտական գրախոսություն չէ։",
  scope:"Այլ հաշիվը չի հաստատում մասնագիտական անկախություն կամ ինքնություն։ Հիմնական տվյալները չեն տրամադրվում, ուստի աղբյուրը և հաշվարկներն անկախ չեն հաստատվում։ Չկա առևտրի հաստատման կարգավիճակ։",
  id:"Իմ VETO հաշվի ID-ն",copy:"Պատճենել ID",
  invitation:"ՀՐԱՎԻՐԵԼ ԴԻՏՈՐԴ",choose:"Ընտրել մասնավոր արձանագրությունը",member:"Ստուգողի VETO UUID-ն",
  memberHint:"Ստուգողը տրամադրում է իր հաշվի UUID-ն։ Էլ․ հասցեների որոնում չկա։ Ինքդ քեզ հրավիրել չի կարելի։",
  invite:"Ուղարկել հրավեր",sent:"Հրավերը պահպանված է։ Ստացողը կտեսնի այն մուտք գործելուց հետո։",
  duplicate:"Այս ստուգողն արդեն հրավիրված է։",
  outgoing:"ՈՒՂԱՐԿՎԱԾ ՀՐԱՎԵՐՆԵՐ",incoming:"ՍՏԱՑՎԱԾ ՀՐԱՎԵՐՆԵՐ",
  emptyOut:"Հրավերներ դեռ չկան։",emptyIn:"Ստացված հրավերներ դեռ չկան։",
  response:"ՍՏՈՒԳՈՂԻ ԿԱՐԾԻՔ",decision:"Եզրակացություն",note:"Կարճ դիտարկում՝ մինչև 1200 նիշ",send:"Գրանցել մեկ եզրակացություն",saved:"Կարծիքը պահպանվել է և չի կարող փոփոխվել հաշվի կողմից։",
  refresh:"Թարմացնել",none:"Եզրակացություն չկա։",submitted:"ԵԶՐԱԿԱՑՈՒԹՅՈՒՆԸ ՊԱՀՊԱՆՎԱԾ Է",created:"Ամսաթիվ",
  evidence:"Փաստաթղթի հեշ",reviewer:"Ստուգող",error:"Գործողությունը մերժված է",
  verdicts:["Հրաժարում","Ապացույցները բավարար չեն","Մեթոդի սահմանափակումներ","Մետատվյալները դիտված են, ՉՀԱՍՏԱՏՎԱԾ"],
 },
} as const satisfies Record<AcademyLanguage,Record<string,string|string[]>>;

function labelDecision(d:ReviewDisposition,t:(typeof LABELS)[AcademyLanguage]){
 const index=REVIEW_DISPOSITIONS.indexOf(d);
 return t.verdicts[index]??d;
}
const readable=(time:string,lang:AcademyLanguage)=>new Date(time).toLocaleString(lang==="ru"?"ru-RU":lang==="hy"?"hy-AM":"en-US");

export function GovernanceReviewPanel({
 language,userId,receipts,
}:{language:AcademyLanguage;userId:string;receipts:ReviewVaultRow[]}){
 const t=LABELS[language];
 const [requests,setRequests]=useState<ReviewRequest[]>([]);
 const [responses,setResponses]=useState<ReviewResponse[]>([]);
 const [receiptId,setReceiptId]=useState("");
 const [reviewerId,setReviewerId]=useState("");
 const [reviewRequestId,setReviewRequestId]=useState("");
 const [disposition,setDisposition]=useState<ReviewDisposition>("INSUFFICIENT_EVIDENCE");
 const [note,setNote]=useState("");
 const [busy,setBusy]=useState(false),[fetching,setFetching]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const fetchAll=useCallback(async()=>{
  if(!supabase)return;
  setFetching(true);
  try{
   const [a,b]=await Promise.all([
     supabase.from(REVIEW_REQUESTS_TABLE)
       .select("id,owner_user_id,reviewer_user_id,receipt_id,receipt_sha256,created_at,scope,reviewer_identity_verified,scientific_validation,trading_authorized")
       .order("created_at",{ascending:false}).limit(50),
     supabase.from(REVIEW_RESPONSES_TABLE)
       .select("id,request_id,reviewer_user_id,created_at,disposition,review_note,status,independently_verified,source_authenticated,trading_authorized")
       .order("created_at",{ascending:false}).limit(50),
   ]);
   if(a.error||b.error)throw new Error(a.error?.message??b.error?.message??"Could not read metadata");
   setRequests(parseReviewInvitations(a.data));
   setResponses(parseReviewResponses(b.data));
  }catch(e){setError(e instanceof Error?e.message:"Review governance unavailable");}
  finally{setFetching(false);}
 },[]);
 useEffect(()=>{void fetchAll();},[fetchAll]);
 async function invite(){
  if(!supabase||busy)return;
  const record=receipts.find(x=>x.id===receiptId);
  if(!record){setError("Choose one of your private receipts");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const payload=makeReviewInvitation(record,reviewerId.trim(),userId);
   const {error:failure}=await supabase.from(REVIEW_REQUESTS_TABLE).insert(payload);
   if(failure){
    if(failure.code==="23505"){setNotice(t.duplicate);return;}
    throw new Error(failure.message);
   }
   setReviewerId("");setNotice(t.sent);await fetchAll();
  }catch(e){setError(e instanceof Error?e.message:"Invite failed");}
  finally{setBusy(false);}
 }
 async function respond(){
  if(!supabase||busy)return;
  const request=requests.find(x=>x.id===reviewRequestId);
  if(!request){setError("Choose a received invitation");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const payload=makeReviewResponse(request,disposition,note,userId);
   const {error:failure}=await supabase.from(REVIEW_RESPONSES_TABLE).insert(payload);
   if(failure)throw new Error(failure.message);
   setReviewRequestId("");setNote("");setNotice(t.saved);
   await fetchAll();
  }catch(e){setError(e instanceof Error?e.message:"Response failed");}
  finally{setBusy(false);}
 }
 const sent=requests.filter(x=>x.owner_user_id===userId);
 const inbox=requests.filter(x=>x.reviewer_user_id===userId);
 const answered=new Set(responses.map(x=>x.request_id));
 const pending=inbox.filter(x=>!answered.has(x.id));
 const replyById=new Map(responses.map(x=>[x.request_id,x]));
 return <section className="mt-8 min-w-0 rounded-2xl border border-[#ff604a]/30 bg-[#0b0d0f] p-5 sm:p-7" aria-label="Research governance">
  <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-[.14em] text-[#ff9984]"><UserRoundCheck className="size-5"/>{t.pre}</div>
  <h3 className="mt-5 text-2xl font-black tracking-[-.045em]">{t.head}</h3>
  <p className="mt-4 text-xs leading-7 text-white/70">{t.intro}</p>
  <p className="mt-3 flex items-start gap-2 border-l-2 border-[#ff604a] pl-4 text-[11px] leading-7 text-white/50"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff9888]"/>{t.scope}</p>
  <div className="mt-6 rounded-xl border border-white/10 bg-white/[.025] p-4">
   <p className="text-[11px] font-bold text-white/65">{t.id}</p>
   <div className="mt-3 flex flex-wrap items-center gap-3">
    <code className="min-w-0 flex-1 break-all text-xs text-[#ffb9a9]">{userId}</code>
    <button type="button" onClick={()=>void navigator.clipboard.writeText(userId).then(()=>setNotice(t.copy)).catch(()=>setNotice(userId))}
     className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-bold hover:bg-white/5"><ClipboardCopy className="size-4"/>{t.copy}</button>
   </div>
  </div>
  <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-2">
   <div className="min-w-0 rounded-xl border border-white/10 bg-[#111317] p-4 sm:p-5">
    <h4 className="text-[11px] font-black tracking-[.12em] text-[#ff9984]">{t.invitation}</h4>
    <label className="mt-4 block text-xs font-semibold text-white/60">{t.choose}
     <select value={receiptId} onChange={e=>setReceiptId(e.target.value)}
      className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-[#080a0c] px-3 text-xs text-white">
      <option value="">—</option>{receipts.map(item=><option key={item.id} value={item.id}>{item.frozen_model} · {item.receipt_sha256.slice(0,16)}...</option>)}
     </select>
    </label>
    <label className="mt-4 block text-xs font-semibold text-white/60">{t.member}
     <input type="text" value={reviewerId} onChange={e=>setReviewerId(e.target.value)} maxLength={36}
      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
      className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-[#080a0c] px-3 font-mono text-xs text-white"/>
    </label>
    <p className="mt-3 text-[11px] leading-6 text-white/45">{t.memberHint}</p>
    <button type="button" disabled={!receipts.length||busy||!receiptId||reviewerId.length!==36}
      onClick={()=>void invite()} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ff604a] px-4 text-xs font-black text-black hover:bg-[#ff806d] disabled:opacity-35"><Lock className="size-4"/>{t.invite}</button>
   </div>
   <div className="min-w-0 rounded-xl border border-white/10 bg-[#111317] p-4 sm:p-5">
    <h4 className="text-[11px] font-black tracking-[.12em] text-[#ff9984]">{t.response}</h4>
    <label className="mt-4 block text-xs font-semibold text-white/60">{t.incoming}
     <select value={reviewRequestId} onChange={e=>setReviewRequestId(e.target.value)}
      className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-[#080a0c] px-3 text-xs text-white">
      <option value="">—</option>{pending.map(req=><option key={req.id} value={req.id}>{req.receipt_sha256.slice(0,16)}... · {req.owner_user_id.slice(0,8)}</option>)}
     </select>
    </label>
    <label className="mt-4 block text-xs font-semibold text-white/60">{t.decision}
     <select value={disposition} onChange={e=>setDisposition(e.target.value as ReviewDisposition)}
      className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-[#080a0c] px-3 text-xs text-white">
      {REVIEW_DISPOSITIONS.map(x=><option key={x} value={x}>{labelDecision(x,t)}</option>)}
     </select>
    </label>
    <label className="mt-4 block text-xs font-semibold text-white/60">{t.note}
     <textarea value={note} onChange={e=>setNote(e.target.value)} rows={3} maxLength={1200}
      className="mt-2 w-full rounded-lg border border-white/15 bg-[#080a0c] p-3 text-xs leading-6 text-white"/>
    </label>
    <button type="button" disabled={!reviewRequestId||busy}
     onClick={()=>void respond()} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#ff604a]/40 bg-[#ff604a]/10 px-3 text-center text-xs font-black hover:bg-[#ff604a]/20">
      <MessageSquareWarning className="size-4"/>{t.send}
    </button>
   </div>
  </div>
  <div className="mt-5 flex justify-end">
    <button type="button" onClick={()=>void fetchAll()} disabled={fetching||busy}
      className="min-h-11 rounded-xl border border-white/15 px-4 text-xs font-bold text-white/60 hover:bg-white/5 disabled:opacity-35">{t.refresh}</button>
  </div>
  <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-2">
   {([{items:sent,title:t.outgoing,empty:t.emptyOut},{items:inbox,title:t.incoming,empty:t.emptyIn}] as const).map(block=>
    <div key={block.title} className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4">
     <h4 className="text-[11px] font-black tracking-[.12em] text-[#ff9984]">{block.title} ({block.items.length})</h4>
     {!block.items.length&&<p className="mt-4 text-xs text-white/45">{block.empty}</p>}
     <ol className="mt-4 max-h-80 space-y-3 overflow-y-auto">
      {block.items.map(req=>{
       const opinion=replyById.get(req.id);
       return <li key={req.id} className="min-w-0 rounded-lg border border-white/10 bg-[#090a0c] p-3">
        <p className="break-all font-mono text-[11px] text-white/70">{req.receipt_sha256}</p>
        <p className="mt-2 break-words text-[10px] text-white/45">{t.reviewer}: {req.reviewer_user_id.slice(0,14)}…</p>
        <p className="mt-1 text-[10px] text-white/45">{t.created}: {readable(req.created_at,language)}</p>
        {opinion?<div className="mt-3 border-t border-white/10 pt-3">
          <p className="flex items-center gap-2 text-[10px] font-black text-[#ff9d87]"><ShieldCheck className="size-3.5"/>{t.submitted}: {labelDecision(opinion.disposition,t)}</p>
          {opinion.review_note&&<p className="mt-2 break-words whitespace-pre-wrap text-xs leading-6 text-white/55">{opinion.review_note}</p>}
         </div>:<p className="mt-3 text-xs text-white/45">{t.none}</p>}
       </li>;
      })}
     </ol>
    </div>)}
  </div>
  {notice&&<p role="status" className="mt-5 rounded-lg border border-[#ff604a]/40 p-3 text-xs leading-6 text-[#ffad9c]">{notice}</p>}
  {error&&<p role="alert" className="mt-5 rounded-lg border border-[#ff604a]/40 bg-[#ff604a]/10 p-3 text-xs leading-6 text-[#ffad9c]">{t.error}: {error}</p>}
 </section>;
}
