import test from 'node:test';
import assert from 'node:assert/strict';
import model from '../planner/model.js';
const {point, distance, datePlus, validate, fromClassic}=model;
test('Calendar days across leap month and year end',()=>{
  assert.equal(datePlus('2024-02-28',2),'2024-03-01');
  assert.equal(datePlus('2026-12-31',1),'2027-01-01');
});
test('Zero coordinates are valid, unlocated places do not get fake distances',()=>{
  assert.ok(point({lat:0,lng:0}));
  assert.equal(distance({lat:0,lng:0},{lat:0,lng:1}),'111.2 km');
  assert.equal(distance({},{lat:0,lng:0}),'');
  assert.ok(!point({lat:NaN,lng:1}));
});
test('Restore a multi-city archive with notes and a favorite',()=>{
  const s={active:0,day:0,trips:[{city:'清迈、曼谷',name:'泰国',start:'2027-02-01',money:'THB',days:[{name:'夜市',stops:[{name:'集合',note:'门口',time:'18:30',cost:12.25}]}]}],favorites:[{name:'古城'}]};
  const next=validate(s);
  assert.equal(next.trips[0].days[0].stops[0].cost,12.25);
  assert.equal(next.favorites[0].name,'古城');
  assert.deepEqual(validate(JSON.parse(JSON.stringify(next))),next);
  assert.throws(()=>validate({trips:[],favorites:[]}));
  s.trips[0].start='2027-02-29';assert.throws(()=>validate(s));
});
test('Read legacy routes in their original order without changing the source',()=>{
  const data={cities:{a:{name:'香港',places:[{id:'a',name:'甲'},{id:'b',name:'乙',favorite:true}],routePlans:[{name:'行程',route:['b','a']}]}}};
  const before=JSON.stringify(data);
  const migrated=fromClassic(data);
  assert.equal(migrated.favorites[0].name,'乙');
  assert.equal(migrated.trips[0].days[0].stops.map(p=>p.name).join(''),'乙甲');
  assert.equal(JSON.stringify(data),before);
});
