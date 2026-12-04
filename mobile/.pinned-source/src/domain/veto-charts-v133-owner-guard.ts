/** V133 extra UI-side owner boundary, after server-issued session verification.
 * It never replaces Supabase RLS or server JWT ownership checks.
 */
export function isCurrentChartsMember(
 requestGeneration:number,
 activeGeneration:number,
 expectedUserId:string,
 verifiedUserId:string|null,
):boolean{
 return Number.isSafeInteger(requestGeneration)&&requestGeneration>=0&&
  Number.isSafeInteger(activeGeneration)&&activeGeneration>=0&&
  requestGeneration===activeGeneration&&
  typeof expectedUserId==="string"&&expectedUserId.length>0&&
  expectedUserId===verifiedUserId;
}
