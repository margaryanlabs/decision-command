// Display-only language mapping. Raw receipts and exported JSON stay unchanged.
const labels=Object.freeze({
 UP:["Up","Рост"],DOWN:["Down","Снижение"],RANGE:["Range","Диапазон"],NEUTRAL:["Neutral","Нейтральная"],
 WAIT:["Wait","Ожидание"],CONTINUE_RESEARCH:["Continue research","Продолжить исследование"],NO_TRADE:["No trade","Без сделки"],
 FINISHED:["Finished","Завершена"],EXPIRED:["Expired","Срок истёк"],CONTEXT_CHANGED:["Context changed","Контекст изменён"],CAPACITY:["Capacity reached","Достигнут лимит записей"],ACTIVE:["Active","Активна"],
 NO_DIRECTIONAL_HYPOTHESIS:["No directional hypothesis","Нет направленной гипотезы"],INCONCLUSIVE_RANGE:["Inconclusive range","Диапазон: нет вывода"],DIRECTION_CONSISTENT:["Direction consistent","Направление совпадает"],DIRECTION_CONFLICT:["Direction conflict","Противоречие направления"],
 NOT_NEW_EVIDENCE:["Not new evidence","Нет новых доказательств"],NO_PRIOR_DIRECTIONAL_HYPOTHESIS:["No prior directional hypothesis","Нет прежней направленной гипотезы"],UNCHANGED_DIRECTIONAL_RELATION:["Directional relation unchanged","Соответствие не изменилось"],NEW_DIRECTIONAL_CONFLICT:["New directional conflict","Новое противоречие направления"],NEW_DIRECTIONAL_CONSISTENCY:["New directional consistency","Новое совпадение направления"],BECAME_INCONCLUSIVE:["Became inconclusive","Вывод стал неопределённым"],
 RANGE_NOT_DIRECTION:["Range is not a direction","Диапазон не задаёт направление"],REPLAY_ONLY:["Replay only","Только Replay"],VIEW_BEHIND_ANALYSIS:["Viewport behind analysis","Видимая область отстаёт от анализа"],BROKEN_OBJECT:["Broken object","Пробитый объект"],UNCONFIRMED_OBJECT:["Unconfirmed object","Неподтверждённый объект"],OPPOSING_BOS:["Opposing structure break","Противоположный пробой структуры"],SHIFT_CANDIDATE:["Possible structure shift","Возможный сдвиг структуры"],
});
export function intelligenceDisplayLabel(code,ru){
 if(code===null||code===undefined||code==="")return "—";
 return typeof code==="string"&&Object.hasOwn(labels,code)?labels[code][ru?1:0]:String(code);
}
