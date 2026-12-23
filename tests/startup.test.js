'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');

test('the ranking still loads if the draw scripts are missing',async()=>{
  const nodes={};
  const document={
    getElementById(id){
      return nodes[id]??={
        classList:{toggle(){}},closest(){return this},addEventListener(){}
      };
    },
    querySelectorAll:()=>[],addEventListener(){}
  };
  const movies=[{id:1,title:'Filme de teste',personal_rating:8,content_type:'movie'}];
  const context=vm.createContext({
    document,
    fetch:async url=>({ok:true,json:async()=>url==='/api/movies'?movies:{}}),
    console:{error(){}}
  });
  vm.runInContext(app,context);
  await vm.runInContext('init()',context);
  assert.equal(nodes['stat-total'].textContent,1);
  assert.match(nodes['tiers-container'].innerHTML,/Filme de teste/);
  assert.match(nodes['startup-message'].textContent,/Sorteios/);
  vm.runInContext("state.view='grid';render()",context);
  assert.match(nodes['grid-container'].innerHTML,/Filme de teste/);
});
