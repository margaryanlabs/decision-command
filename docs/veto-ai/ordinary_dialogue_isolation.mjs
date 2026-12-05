// Acceptance helper only: two positive owner controls and mutual negative controls.
export async function verifySymmetricHistories({a,b,idA,idB,expectedA,expectedB,read,list,remove}) {
  if (!idA || !idB || idA === idB || !expectedA?.length || !expectedB?.length) throw new Error("INVALID_ISOLATION_FIXTURE");
  const require = (condition, code) => { if (!condition) throw new Error(code); };
  const own = async (gateway,id,expected,code) => {
    const turns = await read(gateway,id);
    const entry = await list(gateway,id);
    require(Array.isArray(turns) && turns.length === expected.length && entry?.count === expected.length &&
      turns.every((turn,i) => turn.question === expected[i].question && turn.reply?.answer === expected[i].answer), code);
  };
  const absent = async (gateway,id) => {
    const turns = await read(gateway,id);
    require(Array.isArray(turns) && turns.length === 0 && !(await list(gateway,id)), "NON_OWNER_HISTORY_VISIBLE");
  };
  await own(a,idA,expectedA,"OWNER_HISTORY_MISSING");
  await absent(b,idA);
  await absent(a,idB);
  await own(b,idB,expectedB,"VISITOR_HISTORY_MISSING");
  await remove(b,idA);
  await own(a,idA,expectedA,"NON_OWNER_DELETED_CONVERSATION");
  await remove(a,idB);
  await own(b,idB,expectedB,"NON_OWNER_DELETED_CONVERSATION");
}
