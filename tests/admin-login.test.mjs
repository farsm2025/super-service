import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import * as crypto from 'node:crypto';
import ts from 'typescript';

test('session recheck uses only the existing session cookie and returns no identity data',async()=>{
  for(const authenticated of [false,true]){
    let checks=0;
    const route=load('../app/api/gestion/auth/session/route.ts',{
      'next/server':{NextResponse:{json:(body,options)=>Response.json(body,options)}},
      '@/lib/admin-auth':{getAdminSession:async()=>{checks++;return authenticated?{id:'session',email:'private@example.com'}:null}},
    });
    const response=await route.GET();
    assert.equal(checks,1);
    assert.equal(response.status,authenticated?200:401);
    assert.match(response.headers.get('cache-control'),/private, no-store/);
    assert.deepEqual(await response.json(),{authenticated});
  }
});

test('session verification failure is reported as unavailable',async()=>{
  const route=load('../app/api/gestion/auth/session/route.ts',{
    'next/server':{NextResponse:{json:(body,options)=>Response.json(body,options)}},
    '@/lib/admin-auth':{getAdminSession:async()=>{throw new Error('database unavailable')}},
  });
  const response=await route.GET();
  assert.equal(response.status,503);
});

function load(path,dependencies){
  const source=readFileSync(new URL(path,import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}});
  const exports={};
  vm.runInNewContext(outputText,{exports,URL,URLSearchParams,console:{error(){},info(){}},process:{env:{}},require(name){
    assert.ok(name in dependencies,`Unexpected dependency ${name}`);
    return dependencies[name];
  }});
  return exports;
}
function route({loggedIn=false,valid=true}={}){
  let exchanges=0;
  const handlers=load('../app/api/gestion/auth/verify/route.ts',{
    'next/server':{NextResponse:class extends Response{
      static redirect(url,status){
        const response=new Response(null,{status,headers:{Location:url}});
        response.cookies={set(name,value,options){
          assert.equal(options.httpOnly,true);assert.equal(options.secure,true);
          response.headers.append('Set-Cookie',`${name}=${value}`);
        }};
        return response;
      }
    }},
    '@/lib/admin-auth':{
      getAdminSession:async()=>loggedIn?{id:'session'}:null,
      exchangeMagicLink:async()=>{exchanges++;return valid?'session-token':null;},
      sessionCookieName:'super_service_admin_session',
    },
    '@/lib/site':{safeSiteOrigin:url=>new URL(url).origin,absoluteUrl:(path,origin)=>new URL(path,origin).toString()},
  });
  return {...handlers,exchanges:()=>exchanges};
}
test('new email link carries its code and appointment in the fragment, outside the HTTP URL',()=>{
  const h=load('../lib/admin-login-link.ts',{});
  const id='00000000-0000-0000-0000-000000000001';
  const url=new URL(h.magicLinkPath('test_code-123',id),'https://preview.vercel.app');
  assert.equal(url.pathname,'/gestion/connexion');
  assert.equal(url.search,'');
  const parsed=h.parseMagicLinkFragment(url.hash);
  assert.equal(parsed.token,'test_code-123');
  assert.equal(parsed.appointmentId,id);
});
test('fragment parser rejects missing or malformed codes and ignores invalid appointment IDs',()=>{
  const h=load('../lib/admin-login-link.ts',{});
  for(const fragment of ['', '#token=old', '#connexion=', '#connexion=%3Cscript%3E', '#connexion='+ 'a'.repeat(257)]){
    assert.equal(h.parseMagicLinkFragment(fragment),null);
  }
  assert.equal(h.parseMagicLinkFragment('#connexion=valid&demande=invalid').appointmentId,undefined);
});
const origin='https://preview.vercel.app';
function submit(from=origin,token='test-token'){
  return new Request(origin+'/api/gestion/auth/verify',{
    method:'POST',headers:{Origin:from,'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({token,demande:'00000000-0000-0000-0000-000000000001'}),
  });
}
test('opening an old email link displays confirmation without consuming the token',async()=>{
  const h=route();
  const r=await h.GET(new Request(origin+'/api/gestion/auth/verify?token=test-token'));
  assert.equal(h.exchanges(),0);
  assert.equal(r.headers.get('location'),origin+'/gestion/connexion?token=test-token');
  assert.equal(r.headers.get('set-cookie'),null);
  assert.match(r.headers.get('cache-control'),/no-store/);
});
test('the explicit confirmation sets a secure session and preserves the appointment',async()=>{
  const h=route();const r=await h.POST(submit());
  assert.equal(r.status,303);assert.equal(h.exchanges(),1);
  assert.equal(r.headers.get('location'),origin+'/gestion?demande=00000000-0000-0000-0000-000000000001');
  assert.match(r.headers.get('set-cookie'),/^super_service_admin_session=/);
});
test('invalid or expired links do not create a session',async()=>{
  const h=route({valid:false});const r=await h.POST(submit());
  assert.match(r.headers.get('location'),/erreur=lien/);
  assert.equal(r.headers.get('set-cookie'),null);
});
test('an existing valid session opens the planning without reusing the email token',async()=>{
  const h=route({loggedIn:true});
  for(const r of [await h.GET(new Request(origin+'/api/gestion/auth/verify?token=used')),await h.POST(submit())]){
    assert.match(r.headers.get('location'),/\/gestion(?:\?|$)/);
  }
  assert.equal(h.exchanges(),0);
});
test('cross-site login form submissions are rejected before consuming a token',async()=>{
  const h=route();assert.equal((await h.POST(submit('https://other.example'))).status,403);
  assert.equal(h.exchanges(),0);
});
test('redeeming a link creates its session in one atomic database statement',async()=>{
  let calls=0;
  const auth=load('../lib/admin-auth.ts',{
    'node:crypto':crypto,'next/headers':{},'./db':{database:()=>({async query(sql,params){
      calls++;assert.match(sql,/WITH claimed_link/);assert.match(sql,/used_at IS NULL AND expires_at>now\(\)/);
      assert.match(sql,/INSERT INTO admin_sessions/);assert.equal(params.length,2);
      assert.notEqual(params[0],'test-token');return [{id:'session'}];
    }})},
  });
  assert.equal(typeof await auth.exchangeMagicLink('test-token'),'string');assert.equal(calls,1);
});
