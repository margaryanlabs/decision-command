import {useCallback,useEffect,useState} from "react";
import {Link} from "@tanstack/react-router";
import {Archive,CloudUpload,Database,LockKeyhole,ShieldAlert,ShieldCheck} from "lucide-react";
import {supabase} from "@/lib/supabase";
import {GovernanceReviewPanel} from "@/components/academy/governance-review-016";
import type {AcademyLanguage} from "@/lib/academy-language";
import type {EvidenceReview014} from "@/domain/education/evidence-review-014";
import {createPrivateVaultSubmission,selectPrivateVaultHistory,
 VAULT_TABLE,type ReviewVaultRow} from "@/domain/education/review-vault-015";

const LANG={
 ru:{
  eyebrow:"05 / PRIVATE RESEARCH VAULT · 015",heading:"ЦЕНТРАЛИЗОВАННЫЙ ЛИЧНЫЙ АРХИВ",
  pitch:"После воспроизведения расчётов можно добровольно записать краткую квитанцию исследования в вашу учётную запись VETO. Запись находится в базе данных, сохраняется между устройствами и доступна только владельцу.",
  noRaw:"Только контрольные суммы, название выбранной модели, числа наблюдений и результаты MAE. Ни одного исходного ряда цен, CSV, API-ключа или текста исследования мы не отправляем.",
  limitation:"ЭТО НЕ ПУБЛИКАЦИЯ И НЕ НАУЧНАЯ РЕЦЕНЗИЯ. Сервер фиксирует время сохранения и владельца записи, но НЕ подтверждает математическую корректность загруженного клиентом результата, честность исходных данных, независимость проверки или полномочия на торговлю.",
  sign:"Войдите в VETO, чтобы использовать частный архив",signBtn:"Войти / зарегистрироваться",
  ready:"Подключён личный архив",save:"Сохранить квитанцию в частном архиве",saving:"Сохраняем...",
  refresh:"Обновить историю",history:"МОИ ЗАПИСИ",empty:"Пока нет сохранённых квитанций.",
  done:"ЗАПИСЬ СОХРАНЕНА В ЧАСТНОМ АРХИВЕ · НЕ ПОДТВЕРЖДЕНА НЕЗАВИСИМО",
  duplicate:"Эта квитанция уже существует в вашем архиве.",
  failed:"Операция с архивом отклонена",unavailable:"Архив недоступен. Локальная математическая проверка продолжает работать отдельно.",
  claim:"USER-SUBMITTED · UNVERIFIED",outcome:"Итог MAE",date:"Дата записи на сервере",
 },
 en:{
  eyebrow:"05 / PRIVATE RESEARCH VAULT · 015",heading:"YOUR CENTRALIZED, PRIVATE EVIDENCE ARCHIVE",
  pitch:"After independently reproducing the submitted math, you may explicitly save a brief review receipt to your VETO account. The record persists in the database across your devices and is visible only to its owner.",
  noRaw:"Only file fingerprints, frozen model, sample counts and MAE metrics. No price rows, CSV, keys or full uploaded research text leave your device.",
  limitation:"NOT PUBLICATION OR PEER REVIEW. The server records receipt submission time and account ownership but does NOT independently attest mathematical correctness, data origin, blind replication or trade authority.",
  sign:"Sign in to VETO to use your private archive",signBtn:"Sign in / create account",
  ready:"Private archive connected",save:"Save receipt to my private vault",saving:"Saving...",
  refresh:"Refresh history",history:"MY RECEIPTS",empty:"No saved evidence receipts yet.",
  done:"RECEIPT SAVED PRIVATELY · NOT INDEPENDENTLY VERIFIED",
  duplicate:"This exact receipt is already in your private vault.",
  failed:"Private vault operation rejected",unavailable:"Vault is unavailable. Local reproducibility checks remain usable.",
  claim:"USER-SUBMITTED · UNVERIFIED",outcome:"MAE outcome",date:"Server submission time",
 },
 hy:{
  eyebrow:"05 / ՄԱՍՆԱՎՈՐ ՀԵՏԱԶՈՏԱԿԱՆ ԱՐԽԻՎ · 015",heading:"ՁԵՐ ԿԵՆՏՐՈՆԱՑՎԱԾ ՄԱՍՆԱՎՈՐ ԱՐԽԻՎԸ",
  pitch:"Վերահաշվարկից հետո կարող ես կամավոր պահպանել կարճ հետազոտական արձանագրությունը VETO հաշվում։ Այն պահվում է սերվերում և հասանելի է միայն տիրոջը։",
  noRaw:"Պահվում են միայն ֆայլերի հեշերը, ընտրված մոդելը, դիտարկումների քանակը և MAE չափումները։ Գների շարքեր և գաղտնի բանալիներ չեն ուղարկվում։",
  limitation:"ՍԱ ԳԻՏԱԿԱՆ ՀՐԱՊԱՐԱԿՈՒՄ ԿԱՄ ԱՆԿԱԽ ԳՐԱԽՈՍՈՒԹՅՈՒՆ ՉԷ։ Սերվերը գրանցում է պահպանման ժամանակն ու սեփականատիրոջը, բայց չի հաստատում աղբյուրը, մաթեմատիկան կամ առևտրի իրավունքը։",
  sign:"Մուտք գործիր VETO՝ մասնավոր արխիվն օգտագործելու համար",signBtn:"Մուտք / գրանցում",
  ready:"Մասնավոր արխիվը միացված է",save:"Պահպանել արձանագրությունը իմ արխիվում",saving:"Պահպանում...",
  refresh:"Թարմացնել պատմությունը",history:"ԻՄ ԱՐՁԱՆԱԳՐՈՒԹՅՈՒՆՆԵՐԸ",empty:"Դեռ պահպանված գրառումներ չկան։",
  done:"ԳՐԱՌՈՒՄԸ ՊԱՀՊԱՆՎԱԾ Է · ԱՆԿԱԽ ՀԱՍՏԱՏՈՒՄ ՉԿԱ",
  duplicate:"Այս արձանագրությունն արդեն կա քո արխիվում։",
  failed:"Արխիվի սխալ",unavailable:"Արխիվը հասանելի չէ։ Տեղական ստուգումը շարունակում է աշխատել։",
  claim:"USER-SUBMITTED · UNVERIFIED",outcome:"MAE արդյունք",date:"Սերվերի ժամանակ",
 },
} as const satisfies Record<AcademyLanguage,Record<string,string>>;

export function PrivateReviewVaultPanel({language,review}:{
 language:AcademyLanguage;review:EvidenceReview014|null;
}){
 const t=LANG[language];
 const [userId,setUserId]=useState<string|null>(null);
 const [checking,setChecking]=useState(true);
 const [rows,setRows]=useState<ReviewVaultRow[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [loadFailed,setLoadFailed]=useState(false);

 const load=useCallback(async()=>{
  if(!supabase){setChecking(false);setLoadFailed(true);return;}
  try{
   // Verify with Auth server rather than trusting a cached JWT identity.
   const auth=await supabase.auth.getUser();
   if(auth.error||!auth.data.user){setUserId(null);setRows([]);setError("");return;}
   setUserId(auth.data.user.id);
   const {data,error:failure}=await supabase.from(VAULT_TABLE)
    .select("id,owner_user_id,created_at,protocol,receipt_sha256,discovery_file_sha256,replication_file_sha256,claimed_data_category,frozen_model,original_observations,confirmation_observations,baseline_mae,frozen_mae,mae_improvement,outcome,known_attempts_claim,local_calculation_checks,unverified_external_claims,review_status,source_authenticated,independently_peer_reviewed,trading_authorized,auto_promotion_allowed")
    .order("created_at",{ascending:false}).limit(25);
   if(failure)throw new Error(failure.message);
   setRows(selectPrivateVaultHistory(data));
   setLoadFailed(false);
  }catch(e){setLoadFailed(true);setError(e instanceof Error?e.message:"Private database unavailable");}
  finally{setChecking(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 async function submit(){
  if(!supabase||!userId||!review||busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   const payload=createPrivateVaultSubmission(review);
   // No owner_user_id, timestamps, raw rows or attestation flags are accepted
   // by the browser's SQL column grants. Supabase validates the signed JWT.
   const result=await supabase.from(VAULT_TABLE).insert(payload)
    .select("id,receipt_sha256").single();
   if(result.error){
    if(result.error.code==="23505"){
      setNotice(t.duplicate);await load();return;
    }
    throw new Error(result.error.message);
   }
   setNotice(t.done);
   await load();
  }catch(e){setError(e instanceof Error?e.message:"Receipt was not saved");}
  finally{setBusy(false);}
 }
 return <section id="research-vault" className="mt-6 min-w-0 scroll-mt-24 rounded-2xl border border-[#ff614a]/30 bg-[radial-gradient(circle_at_100%_0%,rgba(255,97,74,.09),transparent_58%),#101114] p-5 sm:p-8">
  <p className="flex items-center gap-2 text-[10px] font-black tracking-[.15em] text-[#ff9a85]"><Archive className="size-5"/>{t.eyebrow}</p>
  <h2 className="mt-5 break-words text-2xl font-black tracking-[-.045em] sm:text-3xl">{t.heading}</h2>
  <p className="mt-4 max-w-4xl text-xs leading-7 text-white/70">{t.pitch}</p>
  <p className="mt-3 flex items-start gap-2 text-xs leading-7 text-white/55"><Database className="mt-1 size-4 shrink-0 text-[#ff917b]"/>{t.noRaw}</p>
  <p className="mt-4 max-w-4xl border-l-2 border-[#ff614a] pl-4 text-[11px] leading-7 text-white/50">{t.limitation}</p>
  {checking?<p className="mt-7 text-xs text-white/50">CONNECTING RESEARCH VAULT...</p>:
  !userId?<div className="mt-7 flex flex-wrap items-center gap-4">
    <p className="text-xs leading-6 text-white/60">{t.sign}</p>
    <Link to="/auth" className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-[#ff614a]/50 bg-[#ff614a]/10 px-5 text-xs font-bold hover:bg-[#ff614a]/20">
     <LockKeyhole className="size-4"/>{t.signBtn}
    </Link>
   </div>:
   <>
    <p className="mt-7 inline-flex items-center gap-2 rounded-full border border-[#ff614a]/35 px-3 py-2 text-[10px] font-black text-[#ffac9b]">
     <ShieldCheck className="size-4"/>{t.ready}
    </p>
    <div className="mt-4 flex flex-wrap gap-3">
     <button type="button" disabled={!review||busy||loadFailed} onClick={()=>void submit()}
      className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#ff614a] px-5 text-xs font-black text-[#1d0604] hover:bg-[#ff836e] disabled:cursor-not-allowed disabled:opacity-35">
      <CloudUpload className="size-4"/>{busy?t.saving:t.save}
     </button>
     <button type="button" disabled={busy} onClick={()=>void load()}
      className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/65 hover:bg-white/5">
       {t.refresh}
     </button>
    </div>
    <h3 className="mt-8 border-t border-white/10 pt-6 text-[11px] font-black tracking-[.12em] text-[#ff9a85]">{t.history}</h3>
    {!rows.length?<p className="mt-4 text-xs text-white/50">{t.empty}</p>:<ol className="mt-4 grid min-w-0 gap-3 md:grid-cols-2">
     {rows.map(item=><li key={item.id} className="min-w-0 rounded-xl border border-white/10 bg-[#090a0c] p-4">
       <p className="text-[10px] font-black text-[#ff9e8d]">{t.claim}</p>
       <p className="mt-2 break-all font-mono text-[11px] text-white/80">{item.frozen_model} · {item.outcome}</p>
       <p className="mt-2 break-all font-mono text-[11px] text-white/55">Δ MAE {item.mae_improvement}</p>
       <p className="mt-3 break-all font-mono text-[10px] leading-5 text-white/40">{item.receipt_sha256}</p>
       <p className="mt-2 text-[10px] text-white/40">{t.date}: {new Date(item.created_at).toLocaleString(language==="ru"?"ru-RU":language==="hy"?"hy-AM":"en-US")}</p>
      </li>)}
     </ol>}
    <GovernanceReviewPanel language={language} userId={userId} receipts={rows}/>
   </>}
   {notice&&<p role="status" className="mt-5 rounded-xl border border-[#ff614a]/35 p-4 text-xs font-bold leading-6 text-[#ffbaa9]">{notice}</p>}
   {error&&<p role="alert" className="mt-5 flex items-start gap-3 rounded-xl border border-[#ff614a]/35 p-4 text-xs leading-6 text-[#ffb1a4]">
    <ShieldAlert className="mt-1 size-4 shrink-0"/>{t.failed}: {error}
   </p>}
   {loadFailed&&<p role="alert" className="mt-4 text-[11px] leading-6 text-[#ffab9c]">{t.unavailable}</p>}
 </section>;
}
