import assert from 'node:assert/strict';
import {AsyncLocalStorage} from 'node:async_hooks';
import test from 'node:test';
import config from '../next.config.ts';
globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
const {unstable_getResponseFromNextConfig: response}=await import('next/experimental/testing/server.js');
test('migration redirects public pages directly and preserves operational links',async()=>{
  process.env.SUPEREQUIPE_CANONICAL='true';
  process.env.SUPEREQUIPE_REDIRECTS='true';
  const pages=['/','/services','/avis','/blog','/devis','/rendez-vous','/mentions-legales','/confidentialite',
    ...['demenagement','nettoyage','location-camion','transport-et-livraison','montage-de-meubles','debarras',
      'petits-travaux-jardinage','cartons-demenagement'].map(slug=>'/services/'+slug)];
  for(const host of ['super-service.ch','www.super-service.ch','kings-and-queens-transport.ch','www.kings-and-queens-transport.ch']){
    const routes=pages.concat('/blog/exemple','/sitemap.xml').map(path=>[path,path]);
    if(host.includes('kings-and-queens'))routes.push(['/contact','/devis'],['/353-2','/'],['/services-de-demenagement','/services/demenagement']);
    for(const [path,target] of routes){
      const r=await response({url:'https://'+host+path+'?utm_source=test',headers:{host},nextConfig:config});
      assert.equal(r.status,301);assert.equal(r.headers.get('location'),'https://superequipe.ch'+target+'?utm_source=test');
    }
  }
  for(const path of ['/gestion','/api/gestion/heures','/studio','/avis/moderer','/rendez-vous/confirmer','/manifest.webmanifest']){
    const host='super-service.ch';
    const r=await response({url:'https://'+host+path,headers:{host},nextConfig:config});
    assert.equal(r.headers.get('location'),null);
  }
});
