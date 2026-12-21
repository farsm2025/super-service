import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function loadModule(file, env, dependencies={}, globals={}) {
  const source=readFileSync(new URL(`../lib/${file}.ts`,import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}});
  const exports={};
  vm.runInNewContext(outputText,{
    exports, process:{env}, URL, crypto:globalThis.crypto, Buffer, console,
    fetch(){throw new Error("Unexpected network request");},
    ...globals,
    require(name){
      assert.ok(name in dependencies,`Unexpected dependency ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}

test('preview database never falls back to production and shares the quote test connection',()=>{
  const env={VERCEL_ENV:'preview',DATABASE_URL:'production'};
  const {database}=loadModule('db',env,{'@neondatabase/serverless':{neon:url=>url}});
  assert.throws(()=>database(),/sans base Neon de test/);
  env.QUOTE_NOTES_TEST_DATABASE_URL='legacy-test';
  assert.equal(database(),'legacy-test');
  env.TEST_DATABASE_URL='shared-test';
  assert.equal(database(),'shared-test');
  env.VERCEL_ENV='production';
  assert.equal(database(),'production');
});

test('preview emails require an explicit test recipient',()=>{
  const env={VERCEL_ENV:'preview'};
  const {emailRecipient}=loadModule('email-recipient',env);
  assert.throws(()=>emailRecipient('customer@example.com'),/bloqué/);
  env.PREVIEW_EMAIL_TO='invalid';
  assert.throws(()=>emailRecipient('customer@example.com'),/bloqué/);
  env.PREVIEW_EMAIL_TO=' test@example.com ';
  assert.equal(emailRecipient('customer@example.com'),'test@example.com');
  env.VERCEL_ENV='production';
  assert.equal(emailRecipient('customer@example.com'),'customer@example.com');
});

test('preview links stay on the preview and indexing stays disabled',()=>{
  const {absoluteUrl,SITE_LAUNCHED}=loadModule('site',{
    VERCEL_ENV:'preview',VERCEL_URL:'migration-test.vercel.app',SITE_LAUNCHED:'true',
  });
  assert.equal(absoluteUrl('/rendez-vous/confirmer?token=test'),
    'https://migration-test.vercel.app/rendez-vous/confirmer?token=test');
  assert.equal(SITE_LAUNCHED,false);
});

test('preview review mutations cannot write to production Sanity',async()=>{
  const reviews=loadModule('reviews',{
    VERCEL_ENV:'preview',SANITY_API_TOKEN:'dummy',
  },{
    './site':{SITE_URL:'https://migration-test.vercel.app'},
    './email-recipient':{emailRecipient:value=>value},
  });
  await assert.rejects(()=>reviews.createPendingReview({
    name:'Test',email:'test@example.com',service:'Test',rating:'5',comment:'Test',
  }),/Sanity bloquée/);
});

test('preview Google Calendar sync and deletion never call external services',async()=>{
  const calendar=loadModule('google-calendar',{
    VERCEL_ENV:'preview',GOOGLE_CALENDAR_ID:'production',
    GOOGLE_SERVICE_ACCOUNT_EMAIL:'test@example.com',GOOGLE_PRIVATE_KEY:'dummy',
  },{
    'node:crypto':{createSign(){throw new Error('Unexpected signing operation');}},
    './db':{database(){throw new Error('Unexpected database access');}},
  });
  const appointment={googleEventId:'existing-event'};
  assert.equal((await calendar.syncGoogleCalendar(appointment)).synced,false);
  assert.equal((await calendar.removeGoogleCalendarEvent(appointment)).synced,false);
});

test('hours preview sends only the authorized statement to the configured test mailbox',async()=>{
  for(const authorized of [false,true]){
    const env={VERCEL_ENV:'preview',RESEND_API_KEY:'test-key',PREVIEW_EMAIL_TO:'test@example.com',
      PREVIEW_HOURS_REPORT_ID:authorized?'test-report':undefined};
    let sent=0;
    const {emailRecipient}=loadModule('email-recipient',env);
    const sql={async query(query){
      if(query.includes('RETURNING s.id'))return [{id:'test-report',first_name:'Test',last_name:'Migration',
        email:'customer@example.com',cutoff_date:'2026-12-20'}];
      if(query.startsWith('SELECT version'))return [{version:2,lines:[]}];
      return [];
    }};
    const {sendHoursReport}=loadModule('hours-email',env,{
      './email-recipient':{emailRecipient},'@/lib/db':{database:()=>sql},
      '@/lib/hours-pdf':{generateHoursPdf:()=>Buffer.from('%PDF-test')},
    },{async fetch(url,options){
      sent++;
      const payload=JSON.parse(options.body);
      assert.deepEqual(payload.to,['test@example.com']);
      assert.equal(options.headers['Idempotency-Key'],'hours-report-test-report-v2');
      assert.equal(payload.attachments.length,1);
      return {ok:true};
    }});
    assert.equal((await sendHoursReport('test-report')).status,authorized?'sent':'skipped');
    assert.equal(sent,authorized?1:0);
  }
});

test('preview push activation requires opt-in and reminders require both explicit targets',async()=>{
  const env={VERCEL_ENV:'preview',VAPID_PUBLIC_KEY:'test-public',VAPID_PRIVATE_KEY:'test-private'};
  let sends=0;
  let parameters;
  const push={setVapidDetails(){},async sendNotification(){sends++;}};
  const database=()=>({async query(query,params){
    if(query.includes('FROM appointments')){
      assert.match(query,/a.id=\$1::uuid/);
      assert.match(query,/s.id=\$2::uuid/);
      parameters=params;
      return [{appointment_id:env.PREVIEW_PUSH_APPOINTMENT_ID,subscription_id:env.PREVIEW_PUSH_SUBSCRIPTION_ID,
        subscription:{},customer_name:'TEST',customer_address:'TEST',starts_at:'2027-01-16T10:00:00Z',reminder_kind:'day',delivery_key:'test'}];
    }
    return [{id:'claimed'}];
  }});
  const reminders=loadModule('push-notifications',env,{'web-push':{default:push},'./db':{database}});
  await assert.rejects(()=>reminders.sendPushActivationConfirmation({}),/désactivées/);
  await assert.rejects(()=>reminders.sendDueAppointmentReminders(),/bloqués/);
  assert.equal(sends,0);
  env.PREVIEW_PUSH_ENABLED='true';
  await reminders.sendPushActivationConfirmation({});
  assert.equal(sends,1);
  await assert.rejects(()=>reminders.sendDueAppointmentReminders(),/bloqués/);
  env.PREVIEW_PUSH_APPOINTMENT_ID='00000000-0000-0000-0000-000000000001';
  await assert.rejects(()=>reminders.sendDueAppointmentReminders(),/bloqués/);
  env.PREVIEW_PUSH_SUBSCRIPTION_ID='00000000-0000-0000-0000-000000000002';
  assert.equal((await reminders.sendDueAppointmentReminders()).sent,1);
  assert.deepEqual(Array.from(parameters),[env.PREVIEW_PUSH_APPOINTMENT_ID,env.PREVIEW_PUSH_SUBSCRIPTION_ID]);
  env.VERCEL_ENV='production';
  await reminders.sendDueAppointmentReminders();
  assert.deepEqual(Array.from(parameters),[null,null]);
});
