/** Short, optional display-only emphasis of already available evidence. */
export const ANALYSIS_REVEAL_DURATION_MS=420;
export type AnalysisRevealStage="structure"|"levels"|"confluence"|"scenarios";
export function analysisRevealStage(kind:string,overlap:boolean):AnalysisRevealStage|null{
 if(kind==="scenario")return "scenarios";
 if(kind==="structure_event"||kind==="swing")return "structure";
 if(overlap&&(kind==="support_zone"||kind==="resistance_zone"||kind==="trendline"))return "confluence";
 if(kind==="support_zone"||kind==="resistance_zone"||kind==="trendline"||kind==="fibonacci")return "levels";
 return null;
}
export function canRevealAnalysis(input:{ready:boolean;replaying:boolean;waiting:boolean;sourceFailed:boolean;visibleCount:number;reducedMotion:boolean;drawing:boolean}):boolean{
 return input.ready&&!input.replaying&&!input.waiting&&!input.sourceFailed&&Number.isFinite(input.visibleCount)&&input.visibleCount>0&&!input.reducedMotion&&!input.drawing;
}
