import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function loadModule(file, env, dependencies={}) {
  const source=readFileSync(new URL(`../lib/${file}.ts`,import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}});
  const exports={};
  vm.runInNewContext(outputText,{
    exports, process:{env}, URL, crypto:globalThis.crypto,
    fetch(){throw new Error("Unexpected network request");},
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
