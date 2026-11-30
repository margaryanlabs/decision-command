"""Bounded hosted dialogue acceptance using only synthetic actors and QA API."""
import uuid
import time
import runtime_gate

def run(request):
    a,b = str(uuid.uuid4()),str(uuid.uuid4())
    conversation = str(uuid.uuid4())
    first_id,second_id = str(uuid.uuid4()),str(uuid.uuid4())
    key = {"conversation_id":conversation}
    first = {**key,"request_id":first_id,"symbol":"BTCUSDT","locale":"en",
             "question":"Market price","include_previous":False,"consent_to_store":True}
    second = {**first,"request_id":second_id,"question":"Financial memory history","include_previous":True}
    def require(ok,code):
        runtime_gate.require(ok,code)
    def call(action,body,actor,status=200):
        actual,result=request("POST","/v1/dialogue/"+action,body,actor)
        require(actual==status,"DIALOGUE_"+action.upper()+"_HTTP_"+str(actual))
        return result
    def read(actor):
        r=call("read",key,actor)
        require(r.get("version")=="ai-dialogue-v1" and r.get("conversation_id")==conversation
                and isinstance(r.get("turns"),list),"DIALOGUE_READ_ENVELOPE")
        return r["turns"]
    def listed(actor):
        r=call("list",{},actor)
        require(r.get("version")=="ai-dialogue-v1" and isinstance(r.get("conversations"),list),"DIALOGUE_LIST_ENVELOPE")
        return [x for x in r["conversations"] if x.get("conversation_id")==conversation]
    try:
        call("list",{},None,404)
        require(not read(a) and not read(b) and not listed(a) and not listed(b),"DIALOGUE_NOT_EMPTY")
        call("ask",{**first,"consent_to_store":False},a,422)
        require(not read(a),"DIALOGUE_NO_CONSENT_WRITE")
        call("ask",second,a,409)
        reply=call("ask",first,a)
        runtime_gate.observation(reply,"BTCUSDT",int(time.time()*1000),("market",))
        replay=call("ask",first,a)
        require(replay==reply,"DIALOGUE_IDEMPOTENCY")
        call("ask",{**first,"question":"Changed question"},a,409)
        followup=call("ask",second,a)
        runtime_gate.observation(followup,"BTCUSDT",int(time.time()*1000),("market","memory"))
        rows=read(a)
        require(len(rows)==2 and [r["ordinal"] for r in rows]==[1,2]
                and [r["request_id"] for r in rows]==[first_id,second_id]
                and all(r["state"]=="complete" for r in rows)
                and rows[0]["reply"]==reply and rows[1]["reply"]==followup,"DIALOGUE_PERSISTENCE")
        require(len(listed(a))==1 and listed(a)[0].get("turns")==2,"DIALOGUE_LIST_COUNT")
        require(not read(b) and not listed(b),"DIALOGUE_ACTOR_LEAK")
        call("delete",key,b)
        require(read(a)==rows,"DIALOGUE_CROSS_ACTOR_DELETE")
        call("delete",key,a)
        require(not read(a) and not listed(a),"DIALOGUE_DELETE")
    finally:
        # Only the synthetic conversation for these two random identities.
        for actor in (a,b):
            call("delete",key,actor)
            require(not read(actor),"DIALOGUE_CLEANUP")
    return {"status":"HOSTED_DIALOGUE_PASS","synthetic_actors":2,"completed_turns":2,
            "idempotency":True,"consent_required":True,"context_required":True,
            "cross_actor_read_list_delete_isolated":True,"deleted":True,
            "direct_database_rls_verified":False,"browser_verified":False}
