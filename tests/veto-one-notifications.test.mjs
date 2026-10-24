import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  DEFAULT_VETO_NOTIFICATION_PREFERENCES,
  parseVetoNotificationPreferences,
  parseVetoNotificationRequest,
  notificationStatusText,
} from "../src/domain/veto-one-notifications.ts";
import { handleVetoNotificationPreferences } from "../src/lib/veto-one-notifications.server.ts";

const TOKEN="12345678:abcdefghijklmnopqrstuvwxyz-long-test-token";
function signed(at=Date.now()){
  const params=new URLSearchParams({
    auth_date:String(Math.floor(at/1000)),
    user:JSON.stringify({id:456789,first_name:"Проверяющий"}),
  });
  const sorted=[...params].sort(([a],[b])=>a.localeCompare(b))
    .map(([k,v])=>k+"="+v).join("\n");
  const secret=createHmac("sha256","WebAppData").update(TOKEN).digest();
  params.set("hash",createHmac("sha256",secret).update(sorted).digest("hex"));
  return params.toString();
}
test("Notifications default to OFF, separate from followed channels",()=>{
  assert.equal(DEFAULT_VETO_NOTIFICATION_PREFERENCES.enabled,false);
  assert.equal(DEFAULT_VETO_NOTIFICATION_PREFERENCES.frequency,"daily");
  assert.equal(notificationStatusText(DEFAULT_VETO_NOTIFICATION_PREFERENCES,false),"Уведомления выключены");
  assert.match(notificationStatusText({enabled:true,frequency:"daily"},false),/ещё не запущена/);
  assert.deepEqual(parseVetoNotificationPreferences({enabled:true,frequency:"limited"}),{
    enabled:true,frequency:"limited",
  });
  assert.equal(parseVetoNotificationPreferences({enabled:"yes",frequency:"daily"}),null);
  assert.equal(parseVetoNotificationPreferences({enabled:true,frequency:"spam"}),null);
  assert.equal(parseVetoNotificationPreferences({enabled:true,frequency:"daily",user_id:42}),null);
});
test("Strict API payload never accepts caller-provided identity or consent timestamp",()=>{
  const input={action:"save",initData:signed(),preferences:{enabled:true,frequency:"daily"}};
  assert.deepEqual(parseVetoNotificationRequest(input),{
    action:"save",initData:input.initData,preferences:input.preferences,
  });
  assert.equal(parseVetoNotificationRequest({...input,telegram_user_id:777}),null);
  assert.equal(parseVetoNotificationRequest({...input,consentedAt:"now"}),null);
  assert.equal(parseVetoNotificationRequest({...input,preferences:{...input.preferences,role:"admin"}}),null);
  assert.equal(parseVetoNotificationRequest({action:"read",initData:signed(),preferences:input.preferences}),null);
});

async function withMock(fn){
  const old={
    fetch:globalThis.fetch,
    root:process.env.SUPABASE_URL,
    key:process.env.SUPABASE_SECRET_KEY,
    feature:process.env.VETO_ONE_NOTIFICATION_SETTINGS_ENABLED,
  };
  process.env.SUPABASE_URL="https://test-notifications.supabase.co";
  process.env.SUPABASE_SECRET_KEY="test-service-secret-key-with-length-123";
  process.env.VETO_ONE_NOTIFICATION_SETTINGS_ENABLED="true";
  try{return await fn();}
  finally {
    globalThis.fetch=old.fetch;
    for(const [env,value] of [
      ["SUPABASE_URL",old.root],
      ["SUPABASE_SECRET_KEY",old.key],
      ["VETO_ONE_NOTIFICATION_SETTINGS_ENABLED",old.feature],
    ]){
      if(value===undefined)delete process.env[env];
      else process.env[env]=value;
    }
  }
}
test("Read with verified Telegram identity never emits a message or an entitlement",async()=>{
  await withMock(async()=>{
    const requests=[];
    globalThis.fetch=async(url,options={})=>{
      requests.push({url:String(url),method:options.method||"GET"});
      return Response.json([]);
    };
    const result=await handleVetoNotificationPreferences({action:"read",initData:signed()},TOKEN);
    assert.equal(result.status,200);
    assert.equal(result.preferences.enabled,false);
    assert.equal(result.deliveryEnabled,false);
    assert.equal(requests.length,1);
    assert.ok(requests.every(r=>r.url.includes("supabase.co/rest/v1")));
  });
});
test("Opt-in is explicitly persisted with user identity derived from initData",async()=>{
  await withMock(async()=>{
    const writes=[];
    globalThis.fetch=async(url,options={})=>{
      if(options.method==="POST"){
        writes.push(JSON.parse(options.body));
        return Response.json([{enabled:true,frequency:"limited"}]);
      }
      return Response.json([{enabled:true,frequency:"limited",
        consented_at:"2026-10-24T10:00:00Z",updated_at:"2026-10-24T10:00:00Z"}]);
    };
    const response=await handleVetoNotificationPreferences({
      action:"save",initData:signed(),preferences:{enabled:true,frequency:"limited"},
    },TOKEN);
    assert.equal(response.status,200);
    assert.equal(response.preferences.enabled,true);
    assert.equal(response.deliveryEnabled,false);
    assert.equal(writes.length,1);
    assert.equal(writes[0].telegram_user_id,456789);
    assert.deepEqual(Object.keys(writes[0]).sort(),[
      "consent_version","enabled","frequency","telegram_user_id",
    ]);
  });
});
test("Feature disabled blocks new opt-in, but NOT user's explicit opt-out",async()=>{
  await withMock(async()=>{
    process.env.VETO_ONE_NOTIFICATION_SETTINGS_ENABLED="false";
    let writes=0;
    globalThis.fetch=async(url,options={})=>{
      if(options.method==="POST"){writes++;return Response.json([]);}
      return Response.json([{enabled:false,frequency:"daily",consented_at:null,updated_at:null}]);
    };
    const optin=await handleVetoNotificationPreferences({
      initData:signed(),action:"save",preferences:{enabled:true,frequency:"daily"},
    },TOKEN);
    assert.equal(optin.status,503);
    assert.equal(writes,0);
    const optout=await handleVetoNotificationPreferences({
      initData:signed(),action:"save",preferences:{enabled:false,frequency:"daily"},
    },TOKEN);
    assert.equal(optout.status,200);
    assert.equal(optout.preferences.enabled,false);
    assert.equal(writes,1);
  });
});
test("Forged or expired Telegram payloads fail before storage access",async()=>{
  await withMock(async()=>{
    globalThis.fetch=async()=>{throw Error("MUST_NOT_CALL_STORAGE");};
    assert.equal((await handleVetoNotificationPreferences({
      initData:"forged",action:"read",
    },TOKEN)).status,401);
    assert.equal((await handleVetoNotificationPreferences({
      initData:signed(Date.now()-400_000),action:"read",
    },TOKEN)).status,401);
  });
});
test("Notifications are Russian-first settings, with no delivery worker enabled",()=>{
  const ui=readFileSync(new URL("../src/components/telegram/veto-one-notification-settings.tsx",import.meta.url),"utf8");
  const api=readFileSync(new URL("../src/routes/api.telegram.notifications.ts",import.meta.url),"utf8");
  const server=readFileSync(new URL("../src/lib/veto-one-notifications.server.ts",import.meta.url),"utf8");
  assert.match(ui,/Сохранить согласие/);
  assert.match(ui,/Отключить уведомления/);
  assert.match(ui,/доставка не работает/);
  assert.doesNotMatch(ui+api+server,/sendMessage\s*\(|api.telegram.org\/bot|cron\.schedule/);
});
