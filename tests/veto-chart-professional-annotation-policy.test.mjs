import test from "node:test";
import assert from "node:assert/strict";
import {annotationLabelIds,evidenceAvailableAt,readAnnotationDensity} from "../src/domain/chart-annotation-policy.ts";
const make=(id,kind,score,state="CONFIRMED",confirmedAt=100)=>({id,kind,state,confirmedAt,priority:{score}});
const objects=[make("s1","support_zone",99),make("s2","support_zone",98),make("r","resistance_zone",80),make("bos","structure_event",70),make("pivot","swing",60),make("fib","fibonacci",50),make("tl","trendline",40),make("old","trendline",999,"BROKEN"),make("shift","structure_event",999,"CANDIDATE")];
test("automatic annotation budget is responsive, diverse and prioritizes confirmed evidence",()=>{
 assert.deepEqual([...annotationLabelIds(objects,null,320,200,"auto")],["s1","r","bos"]);
 assert.equal(annotationLabelIds(objects,null,1000,400,"auto").size,6);
 assert.deepEqual([...annotationLabelIds(objects,"s2",320,200,"auto")],["s2","r","bos"]);
 assert.equal(annotationLabelIds(objects,null,320,200,"auto").has("old"),false);
 assert.deepEqual([...annotationLabelIds([...objects].reverse(),null,320,200,"auto")],["s1","r","bos"]);
});
test("minimal retains deliberate selection; detailed can show additional labels",()=>{
 assert.deepEqual([...annotationLabelIds(objects,null,1200,600,"minimal")],[]);
 assert.deepEqual([...annotationLabelIds(objects,"old",1200,600,"minimal")],["old"]);
 assert.equal(annotationLabelIds(objects,null,1200,600,"detailed").has("s2"),true);
 assert.deepEqual([...annotationLabelIds(objects,"bos",100,50,"auto")],["bos"]);
 assert.equal(readAnnotationDensity("unexpected"),"auto");
});
test("do not expose explanations confirmed after the visible closed candle",()=>{
 assert.equal(evidenceAvailableAt(objects[0],99),false);
 assert.equal(evidenceAvailableAt(objects[0],100),true);
 assert.equal(evidenceAvailableAt(objects[0],101),true);
 assert.equal(evidenceAvailableAt(objects[0],null),false);
 assert.equal(evidenceAvailableAt(objects[0],NaN),false);
});
