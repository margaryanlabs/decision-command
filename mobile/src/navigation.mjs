export const tabs = Object.freeze(["ai","markets","charts","activity","you"]);
export const initialWorkspace = () => ({ active: "ai", secondary: null, drafts: {} });
export function selectTab(state, tab) {
  if (!tabs.includes(tab)) return state;
  return { ...state, active: tab, secondary: state.secondary === tab ? null : state.secondary };
}
export function selectSecondary(state, tab) {
  if (tab !== null && (!tabs.includes(tab) || tab === state.active)) return state;
  return { ...state, secondary: tab };
}
export function rememberDraft(state, tab, value) {
  if (!tabs.includes(tab) || typeof value !== "string") return state;
  return { ...state, drafts: { ...state.drafts, [tab]: value.slice(0,4000) } };
}
// Navigation-only contract. No network calls, credentials, trade execution or auth decisions.
export function resolveNavigationAction(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  if (Object.keys(input).some(k => !["type","tab"].includes(k))) return null;
  return input.type === "open_workspace" && tabs.includes(input.tab)
    ? { type: "open_workspace", tab: input.tab } : null;
}

// Promote the focused secondary pane without discarding the user's split configuration.
export function promoteEditablePane(state,tab,dual,editable){
 if(!dual||!editable||!tabs.includes(tab)||state.secondary!==tab||state.active===tab)return state;
 return {...state,active:tab,secondary:state.active};
}
export function roomTab(kind){return kind==="portfolio"?"you":["global","invest","eye","instrument"].includes(kind)?"markets":null}
export function resolveRoomBack(stack){
 if(!Array.isArray(stack)||!stack.length)return null;
 const rooms=stack.slice(0,-1),last=rooms.at(-1),tab=roomTab(last?.kind??stack.at(-1)?.kind);
 return tab?{rooms,tab}:null;
}
