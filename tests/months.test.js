// Run with node --test tests/months.test.js. No browser or network required.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function render(movies, month=null, term=''){
  const elements={'current-count':{}, 'months-container':{}};
  const document={getElementById:id=>elements[id], addEventListener(){}};
  const context=vm.createContext({document,movies,month,term});
  const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
  vm.runInContext(app,context);
  vm.runInContext('Object.assign(state,{movies,month,term});renderMonths()',context);
  return elements['months-container'].innerHTML;
}

const movies=[
  {id:1,title:'A',watched_on:'2026-12-01'},
  {id:2,title:'B',watched_on:'2026-12-31'},
  {id:3,title:'C',watched_on:'2025-12-01'},
  {id:4,title:'D',watched_on:null},
  {id:5,title:'E',watched_on:'2026-12-31',content_type:'series'},
  {id:6,title:'F',watched_on:'',content_type:'series'},
  {id:7,title:'G',watched_on:'2026-02-29'}
];

test('groups only movies, by watch month and year, newest first',()=>{
  const html=render(movies);
  assert.deepEqual([...html.matchAll(/data-month="([^"]+)"/g)].map(m=>m[1]),['2026-12','2025-12','undated']);
  assert.match(html,/Dezembro 2026.*?2 filmes/s);
  assert.match(html,/Dezembro 2025.*?1 filme/s);
  assert.match(html,/Filmes sem data.*?2 filmes/s);
  assert.equal((html.match(/class="watched-day"/g)||[]).length,3);
  assert.doesNotMatch(render(movies,null,'2025'),/Dezembro 2026/);
});

test('drill-down follows date edits and separates missing or invalid dates',()=>{
  const ids=(items,key)=>[...render(items,key).matchAll(/data-open="(\d+)"/g)].map(m=>m[1]);
  assert.deepEqual(ids(movies,'2026-12'),['2','1']);
  assert.deepEqual(ids(movies,'undated'),['4','7']);
  const edited=movies.map(m=>m.id===4?{...m,watched_on:'2026-12-08'}:m);
  assert.deepEqual(ids(edited,'undated'),['7']);
  assert.deepEqual(ids(edited,'2026-12'),['2','4','1']);
  assert.match(render([]),/Filmes sem data/);
});
