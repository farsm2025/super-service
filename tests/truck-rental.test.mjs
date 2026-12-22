import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function load(path, dependencies = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2017}});
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, Date, Intl, console:{error() {}}, process:{env:{}},
    require(name) {
      assert(name in dependencies, `Unexpected dependency ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}
const validation = load('../lib/validation.ts');
const rental = load('../lib/truck-rental.ts', {'./validation':validation});
const service = rental.rentalServices[0].label;
const now = Date.parse('2026-12-22T10:00:00Z');
const booking = (start, end, extra = {}) => ({
  requestType:service, status:'confirmed', rentalStartsAt:start, rentalEndsAt:end, ...extra,
});

test('each vehicle shares availability between its two driver categories', () => {
  assert.equal(rental.rentalServices.length, 8);
  for (const vehicle of rental.rentalVehicles) {
    const categories = rental.rentalServices.filter(option => option.vehicleId === vehicle.id);
    assert.equal(categories.length, 2);
    for (const category of categories) assert.equal(rental.rentalVehicleId(category.label), vehicle.id);
  }
  assert.equal(rental.rentalVehicleId('Déménagement'), null);
});

test('rental period is optional, and irrelevant for other services', () => {
  for (const period of [rental.rentalPeriodInput(service,'',''), rental.rentalPeriodInput('Nettoyage','invalide','')]) {
    assert.equal(period.rentalStartsAt, null);
    assert.equal(period.rentalEndsAt, null);
  }
});

test('Swiss rental times are stored as UTC in both winter and summer', () => {
  assert.equal(rental.rentalPeriodInput(service,'2026-12-22T09:00','2026-12-23T18:00').rentalStartsAt,'2026-12-22T08:00:00.000Z');
  assert.equal(rental.rentalPeriodInput(service,'2027-07-10T09:00','2027-07-11T18:00').rentalStartsAt,'2027-07-10T07:00:00.000Z');
  assert.equal(rental.rentalLocalInput('2027-07-10T07:00:00Z'), '2027-07-10T09:00');
});

test('partial periods, impossible dates, nonexistent Swiss times and reversed periods are rejected', () => {
  for (const [start,end] of [
    ['2026-12-22T09:00',''], ['', '2026-12-22T18:00'],
    ['2027-02-30T09:00','2027-03-01T18:00'],
    ['2027-03-28T02:30','2027-03-28T18:00'],
    ['2026-12-22T18:00','2026-12-22T18:00'],
    ['2026-12-23T09:00','2026-12-22T18:00'],
  ]) assert.throws(() => rental.rentalPeriodInput(service,start,end), rental.RentalPeriodError);
});

test('future and finished bookings leave a truck available now', () => {
  const vehicles = rental.truckAvailability([
    booking('2026-12-22T08:00:00Z','2026-12-22T10:00:00Z'),
    booking('2026-12-22T11:00:00Z','2026-12-22T18:00:00Z'),
  ], now);
  assert(vehicles.every(vehicle => vehicle.reservedUntil === null));
});

test('active, overlapping and back-to-back bookings extend the displayed return', () => {
  const vehicles = rental.truckAvailability([
    booking('2026-12-22T13:00:00Z','2026-12-22T17:00:00Z'),
    booking('2026-12-22T10:00:00Z','2026-12-22T12:00:00Z'),
    booking('2026-12-22T11:00:00Z','2026-12-22T13:00:00Z', {requestType:rental.rentalServices[1].label}),
    booking('2026-12-22T18:00:00Z','2026-12-23T10:00:00Z'),
  ], now);
  assert.equal(vehicles[0].reservedUntil, '2026-12-22T17:00:00.000Z');
  assert(vehicles.slice(1).every(vehicle => vehicle.reservedUntil === null));
});

test('only confirmed or modified appointments with valid rental dates reserve a truck', () => {
  for (const status of ['new_request','awaiting_customer','cancelled','rejected','completed']) {
    assert.equal(rental.truckAvailability([booking('2026-12-22T08:00:00Z','2026-12-22T18:00:00Z',{status})],now)[0].reservedUntil,null);
  }
  assert(rental.truckAvailability([booking('2026-12-22T08:00:00Z','2026-12-22T18:00:00Z',{status:'modified'})],now)[0].reservedUntil);
  assert.equal(rental.truckAvailability([booking(null,null)],now)[0].reservedUntil,null);
});

const responseDependency = {'next/server':{NextResponse:{json:(body,init) => Response.json(body,init)}}};
test('public availability returns only vehicle IDs and dates, never customer data', async () => {
  const route = load('../app/api/camions/disponibilite/route.ts', {
    ...responseDependency, '@/lib/truck-rental':rental,
    '@/lib/db':{database:()=>({query:async()=>[{
      request_type:service, status:'confirmed', rental_starts_at:'2000-01-01T00:00:00Z',
      rental_ends_at:'2099-01-01T00:00:00Z', customer_name:'PRIVATE',customer_email:'private@example.com',
    }]})},
  });
  const response = await route.GET();
  assert.equal(response.status,200);
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  const body = await response.json();
  assert.equal(body.vehicles.length,4);
  assert.equal(body.vehicles[0].reservedUntil,'2099-01-01T00:00:00.000Z');
  assert(!JSON.stringify(body).includes('PRIVATE'));
  assert(!JSON.stringify(body).includes('private@example.com'));
  assert.deepEqual(Object.keys(body.vehicles[0]).sort(),['reservedUntil','vehicleId']);
});

test('database failure reports unavailability instead of claiming trucks are free', async () => {
  const route = load('../app/api/camions/disponibilite/route.ts', {
    ...responseDependency, '@/lib/truck-rental':rental,
    '@/lib/db':{database:()=>({query:async()=>{throw new Error('database unavailable')}})},
  });
  assert.equal((await route.GET()).status,503);
});

test('quote request retains the optional rental period and includes it in its notification', async () => {
  let stored;
  let message;
  const notes = load('../lib/quote-notes.ts', {
    './db':{}, './truck-rental':rental,
    './quote-types':{quoteStatuses:['a_traiter','visite_prevue','devis_envoye','termine']},
  });
  const route = load('../app/api/devis/route.ts', {
    ...responseDependency, '@/lib/validation':validation, '@/lib/truck-rental':rental,
    '@/lib/rate-limit':{rateLimit:()=>true},
    '@/lib/quote-notes':{
      noteInput:notes.noteInput,
      createQuoteNote:async input=>{stored=input;return {...input,id:'00000000-0000-4000-8000-000000000001'}},
      updateQuoteNotificationStatus:async()=>{},
    },
    '@/lib/reviews':{sendQuoteRequest:async body=>{message=body.message;return {internalEmailStatus:'accepted',customerEmailStatus:'accepted'}}},
  });
  const payload = {name:'Test location',phone:'+41790000000',address:'Adresse test',email:'test@example.com',
    service,city:'Lausanne',message:'Location de camion de test',consent:'yes',
    rentalStartsAt:'2026-12-22T09:00',rentalEndsAt:'2026-12-23T18:00'};
  const send = body => route.POST(new Request('https://test.example/api/devis',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  }));
  assert.equal((await send(payload)).status,201);
  assert.equal(stored.rentalStartsAt,'2026-12-22T08:00:00.000Z');
  assert.equal(stored.rentalEndsAt,'2026-12-23T17:00:00.000Z');
  assert.match(message,/Départ.*Retour/);
  stored=null;
  assert.equal((await send({...payload,rentalEndsAt:''})).status,400);
  assert.equal(stored,null);
  assert.equal((await send({...payload,rentalStartsAt:'',rentalEndsAt:''})).status,201);
  assert.equal(stored.rentalStartsAt,null);
});

test('manual rental appointments persist dates, preserve omitted dates and release cancelled bookings', async () => {
  let row = {
    id:'00000000-0000-4000-8000-000000000001',customer_name:'Test',customer_email:'test@example.com',
    customer_phone:'0790000000',customer_address:'Lausanne',request_type:service,reason:'Test',customer_notes:null,
    preferred_date:'2026-12-22',preferred_time_start:'09:00',preferred_time_end:null,
    alternate_date:null,alternate_time_start:null,alternate_time_end:null,
    starts_at:'2026-12-22T08:00:00Z',ends_at:'2026-12-22T09:00:00Z',timezone:'Europe/Zurich',
    status:'confirmed',source:'manual',admin_notes:null,google_event_id:null,
    created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',rental_starts_at:null,rental_ends_at:null,
  };
  const sql = async () => [];
  sql.query = async (query, params) => {
    if (query.startsWith('INSERT INTO appointments')) {
      row = {...row,rental_starts_at:params[15],rental_ends_at:params[16]};
    } else if (query.startsWith('UPDATE appointments SET')) {
      row = {...row,status:params[1],request_type:params[8],rental_starts_at:params[10],rental_ends_at:params[11]};
    }
    return [row];
  };
  const model = load('../lib/appointments.ts', {
    './db':{database:()=>sql}, './truck-rental':rental, './validation':validation,
    './appointment-types':load('../lib/appointment-types.ts'),
  });
  const created = await model.createAppointment({name:'Test',email:'test@example.com',phone:'0790000000',address:'Lausanne',
    requestType:service,reason:'Test',preferredDate:'2026-12-22',preferredTimeStart:'09:00',
    rentalStartsAt:'2026-12-22T09:00',rentalEndsAt:'2026-12-22T18:00'},'manual');
  assert.equal(created.rentalStartsAt,'2026-12-22T08:00:00.000Z');
  const saved = await model.updateAppointment(created.id,{action:'save',adminNotes:'Note ajoutée'});
  assert.equal(saved.rentalEndsAt,'2026-12-22T17:00:00.000Z');
  const cancelled = await model.updateAppointment(created.id,{action:'cancel'});
  assert.equal(cancelled.status,'cancelled');
  assert.equal(rental.truckAvailability([cancelled],now)[0].reservedUntil,null);
  const cleared = await model.updateAppointment(created.id,{action:'save',rentalStartsAt:'',rentalEndsAt:''});
  assert.equal(cleared.rentalStartsAt,null);
  assert.equal(cleared.rentalEndsAt,null);
});
