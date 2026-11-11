import {useEffect,useState} from "react";
import {Cloud,CloudDownload,CloudUpload,ShieldCheck,Trash2} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {
  captureLocalChartPreset,mergeCloudChartPreset,validateCloudChartPreset,
  VETO_CLOUD_WORKSPACE_KEY,VETO_CLOUD_THEME_KEY,
  type VetoCloudChartPreset,
} from "@/domain/veto-charts-v76-cloud-preset";
import "./veto-charts-v76-cloud-preset.css";

const supabase=vetoChartsSupabase();
function friendlyPreset(p:VetoCloudChartPreset):string{
  return p.symbol+" · "+p.interval.toUpperCase()+" · "+
    (p.theme==="dark"?"тёмная тема":"светлая тема")+" · "+p.mode;
}

/**
 * Explicit backup/restore of only visual chart preferences.
 * This does NOT overwrite the separate manual drawings storage key.
 * No silent cloud push/pull: a second device must opt into restoration.
 */
export function VetoChartsCloudPresetPanel({userId}:{userId:string}){
  const [cloud,setCloud]=useState<VetoCloudChartPreset|null>(null);
  const [updatedAt,setUpdatedAt]=useState<string|null>(null);
  const [device,setDevice]=useState<VetoCloudChartPreset|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [deleteArmed,setDeleteArmed]=useState(false);

  useEffect(()=>{
    let active=true;
    try{
      setDevice(captureLocalChartPreset(
        window.localStorage.getItem(VETO_CLOUD_WORKSPACE_KEY),
        window.localStorage.getItem(VETO_CLOUD_THEME_KEY),
      ));
    }catch{setDevice(null);}
    setLoading(true);
    if(!supabase){setLoading(false);return;}
    void (async()=>{
      try{
        const {data,error:loadError}=await supabase.from("vc_chart_presets")
          .select("symbol,interval,theme,mode,layers,updated_at")
          .eq("user_id",userId).maybeSingle();
        if(!active)return;
        if(loadError){setError("Не удалось получить облачные настройки: "+loadError.message);return;}
        const saved=data?validateCloudChartPreset(data):null;
        if(data&&!saved){setError("Облачный пресет повреждён. Локальные данные не изменены.");return;}
        setCloud(saved);
        setUpdatedAt(data?.updated_at??null);
      }catch(e){if(active)setError(String(e));}
      finally{if(active)setLoading(false);}
    })();
    return()=>{active=false;};
  },[userId]);

  const save=async()=>{
    if(!supabase)return;
    setBusy(true);setError("");setNotice("");setDeleteArmed(false);
    try{
      const raw=window.localStorage.getItem(VETO_CLOUD_WORKSPACE_KEY);
      const theme=window.localStorage.getItem(VETO_CLOUD_THEME_KEY);
      const next=captureLocalChartPreset(raw,theme);
      if(!next)throw Error("Откройте графики и выберите рынок. Пока нет корректного локального пресета для сохранения.");
      const timestamp=new Date().toISOString();
      const {error:saveError}=await supabase.from("vc_chart_presets").upsert({
        ...next,user_id:userId,updated_at:timestamp,
      },{onConflict:"user_id"});
      if(saveError)throw saveError;
      setDevice(next);setCloud(next);setUpdatedAt(timestamp);
      setNotice("Настройки сохранены в облаке. На другом устройстве войдите в этот аккаунт и нажмите «Восстановить».");
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  };

  const restore=()=>{
    if(!cloud)return;
    setBusy(true);setError("");setNotice("");setDeleteArmed(false);
    try{
      const oldWorkspace=window.localStorage.getItem(VETO_CLOUD_WORKSPACE_KEY);
      const oldTheme=window.localStorage.getItem(VETO_CLOUD_THEME_KEY);
      const count=window.matchMedia("(max-width:700px)").matches?40:120;
      const merged=mergeCloudChartPreset(oldWorkspace,cloud,count);
      if(!merged)throw Error("Локальные настройки графика повреждены или несовместимы. Ничего не перезаписано.");
      try{
        window.localStorage.setItem(VETO_CLOUD_WORKSPACE_KEY,merged);
        window.localStorage.setItem(VETO_CLOUD_THEME_KEY,cloud.theme);
      }catch{
        // Roll back a partial browser write if storage is full/disabled.
        try{
          if(oldWorkspace===null)window.localStorage.removeItem(VETO_CLOUD_WORKSPACE_KEY);
          else window.localStorage.setItem(VETO_CLOUD_WORKSPACE_KEY,oldWorkspace);
          if(oldTheme===null)window.localStorage.removeItem(VETO_CLOUD_THEME_KEY);
          else window.localStorage.setItem(VETO_CLOUD_THEME_KEY,oldTheme);
        }catch{/* Existing data is not proactively deleted. */}
        throw Error("Браузер не позволил сохранить настройки на устройстве.");
      }
      setDevice(cloud);
      setNotice("Настройки восстановлены на этом устройстве. Нажмите «Открыть графики» ниже. Ваши рисунки сохранены.");
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  };

  const remove=async()=>{
    if(!supabase||!deleteArmed)return;
    setBusy(true);setError("");setNotice("");
    try{
      const {error:deleteError}=await supabase.from("vc_chart_presets")
        .delete().eq("user_id",userId);
      if(deleteError)throw deleteError;
      setCloud(null);setUpdatedAt(null);setDeleteArmed(false);
      setNotice("Облачная копия удалена. Настройки и рисунки на устройствах не изменены.");
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  };

  return <section className="vc76-sync" aria-label="Облачные настройки графика">
    <div className="vc111-cloud-steps"><div><b>01</b><span>Откройте график и выберите настройки.</span></div><div><b>02</b><span>Нажмите «Сохранить настройки».</span></div><div><b>03</b><span>На другом устройстве войдите и нажмите «Загрузить».</span></div></div>
    <div className="vc76-sync-top">
      <span className="vc76-sync-mark"><Cloud size={18}/></span>
      <div><h3>Резервная копия настроек</h3>
        <p>Ручное сохранение выбранного рынка, периода, темы и слоёв анализа</p>
      </div>
    </div>
    <div className="vc76-sync-snapshot">
      <div><span>НА ЭТОМ УСТРОЙСТВЕ</span><strong>{device?friendlyPreset(device):"Откройте график и настройте его"}</strong></div>
      <div><span>ВАША РЕЗЕРВНАЯ КОПИЯ</span><strong>{loading?"Проверяем…":cloud?friendlyPreset(cloud):"Пока нет сохранённой копии"}</strong></div>
    </div>
    {updatedAt&&<div className="vc76-sync-date">Обновлено: {new Date(updatedAt).toLocaleString("ru-RU")}</div>}
    <div className="vc76-sync-actions">
      <button type="button" disabled={busy||loading||!supabase||!device}
        onClick={()=>void save()}><CloudUpload size={16}/> Сохранить настройки</button>
      <button type="button" disabled={busy||loading||!cloud}
        onClick={restore}><CloudDownload size={16}/> Загрузить на устройство</button>
    </div>
    {cloud&&<div className="vc76-sync-delete">
      <button type="button" disabled={busy} onClick={()=>{
        if(!deleteArmed){setDeleteArmed(true);return;}
        void remove();
      }}><Trash2 size={13}/>{deleteArmed?"Подтвердить удаление облачной копии":"Удалить облачную копию"}</button>
      {deleteArmed&&<button type="button" onClick={()=>setDeleteArmed(false)}>Отмена</button>}
    </div>}
    {error&&<p className="vc76-sync-error" role="alert">{error}</p>}
    {notice&&<p className="vc76-sync-success" role="status"><ShieldCheck size={15}/>{notice}</p>}
    <p className="vc76-sync-safety"><ShieldCheck size={14}/>
      Сохраняются только рынок, период, тема и выбранные слои. Линии, сделки Paper Bot и история исследований не синхронизируются. Изменения на втором устройстве применяются только по нажатию кнопки.</p>
  </section>;
}
