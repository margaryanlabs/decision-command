/**
 * V180 Paper Bot — consumer-friendly messaging for server-verified RPC errors.
 * Display only recognized codes. Never use browser text to assign plan access.
 * A planned SQL migration remains OFF until staging acceptance.
 */
export type V180PaperErrorCode=
 "FREE_PAPER_TRIAL_EXHAUSTED"|"FREE_ONE_ACTIVE_AGENT"|
 "FREE_VIRTUAL_CAPITAL_LIMIT"|"RISK_HALT_REQUIRES_REVIEW"|
 "MAX_THREE_ACTIVE_AGENTS"|"MAX_THIRTY_TOTAL_AGENTS"|
 "INVALID_VIRTUAL_CAPITAL"|"PAPER_CONTROL_ERROR";
const descriptions:Readonly<Record<V180PaperErrorCode,{ru:string;en:string}>>={
 FREE_PAPER_TRIAL_EXHAUSTED:{
  ru:"Три бесплатные виртуальные сделки завершены. Для новых Paper-запусков потребуется Pro. Уже открытые виртуальные позиции проверяйте в журнале — закрытие не подтверждено без новой котировки.",
  en:"Your three free virtual trades are completed. New Paper runs require Pro. Review any remaining virtual positions in the ledger; no close is confirmed without a fresh quote.",
 },
 FREE_ONE_ACTIVE_AGENT:{
  ru:"В Free можно запускать один личный Paper Bot одновременно. Дождитесь закрытия открытой виртуальной позиции и остановите другой запуск.",
  en:"Free allows one personal Paper Bot at a time. Wait for any open virtual position to close and stop the other run.",
 },
 FREE_VIRTUAL_CAPITAL_LIMIT:{
  ru:"В Free начальный виртуальный баланс Paper Bot ограничен $1 000. Это не настоящие деньги.",
  en:"Free Paper Bot has a $1,000 starting virtual balance cap. No real money is involved.",
 },
 RISK_HALT_REQUIRES_REVIEW:{
  ru:"Paper Bot остановлен ограничением риска. Проверьте открытые виртуальные позиции и последний подтверждённый mark. Автоматическое закрытие нельзя считать исполненным заранее.",
  en:"Paper Bot is risk-halted. Review open virtual positions and the last recorded mark. A protective close must not be claimed before it is recorded.",
 },
 MAX_THREE_ACTIVE_AGENTS:{
  ru:"Достигнут предел трёх одновременно активных Paper Bot.",
  en:"The maximum of three simultaneously running Paper Bots has been reached.",
 },
 MAX_THIRTY_TOTAL_AGENTS:{
  ru:"Достигнут предел 30 записанных Paper Bot в аккаунте.",
  en:"This account already has the maximum of 30 recorded Paper Bots.",
 },
 INVALID_VIRTUAL_CAPITAL:{
  ru:"Укажите корректный начальный виртуальный баланс.",
  en:"Enter a valid starting virtual balance.",
 },
 PAPER_CONTROL_ERROR:{
  ru:"Не удалось подтвердить действие Paper Bot. Проверьте статус подписки, состояние сервера и историю сделок. Виртуальное исполнение не подтверждено.",
  en:"Paper Bot action could not be confirmed. Check membership, server status and trade history. No virtual execution has been confirmed.",
 },
};
const codes=(Object.keys(descriptions) as V180PaperErrorCode[])
 .filter(code=>code!=="PAPER_CONTROL_ERROR");
export function formatV180PaperControlError(message:unknown,locale:"ru"|"en"):string{
 if(typeof message!=="string")return descriptions.PAPER_CONTROL_ERROR[locale];
 for(const code of codes){
  const i=message.indexOf(code);
  if(i>=0){
   const left=i===0?"":message[i-1]!;
   const right=message[i+code.length]??"";
   if(!/[A-Z_]/.test(left)&&!/[A-Z_]/.test(right))
    return descriptions[code][locale];
  }
 }
 return descriptions.PAPER_CONTROL_ERROR[locale];
}
