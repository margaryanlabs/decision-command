import React from "react";
import {Paperclip,X} from "lucide-react";
import {attachmentAccept} from "./attachment-intake.mjs";
export function AttachmentIntake({intake,ru,busy}){
 const t=(en,r)=>ru?r:en,s=intake.status;
 const errors={"invalid-name":t("Invalid file name","Недопустимое имя файла"),unsupported:t("Unsupported format","Неподдерживаемый формат"),size:t("File must be 12 bytes to 8 MB","Размер от 12 байт до 8 МБ"),signature:t("Header does not match file type","Сигнатура не совпадает с типом файла"),unavailable:t("File could not be read","Не удалось прочитать файл")};
 return <div className="attachment-intake"><label className="attachment-picker"><Paperclip size={15}/><span>{t("Check attachment","Проверить вложение")}</span><input type="file" accept={attachmentAccept} disabled={busy} aria-label={t("Select image or PDF for local check","Выбрать изображение или PDF для локальной проверки")} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)intake.select(file)}}/></label>
 <small>{t("Local header check only · PNG, JPEG, WebP, PDF · up to 8 MB. Upload and AI analysis are not connected.","Только локальная проверка заголовка · PNG, JPEG, WebP, PDF · до 8 МБ. Загрузка и AI-анализ не подключены.")}</small>
 {s&&<div className="attachment-result" role="status"><div>{s.state==="checking"?t("Checking header…","Проверка заголовка…"):s.state==="selected"?<><strong>{s.name}</strong><small>{s.type} · {Math.ceil(s.size/1024)} KB</small><small>{t("Header matches only. Content not analyzed or retained.","Совпадает только заголовок. Содержимое не анализируется и не сохраняется.")}</small></>:errors[s.state]??errors.unavailable}<small>{t("Remove the selection to send a text-only question.","Удалите выбор файла для отправки текстового вопроса.")}</small></div><button type="button" onClick={intake.clear} aria-label={t("Remove attachment selection","Удалить выбор вложения")}><X size={16}/></button></div>}
 </div>
}
