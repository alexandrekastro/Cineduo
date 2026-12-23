'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const draw = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','draw-games.js'),'utf8'),draw);

test('each movie stops at the pointer in its own equal slice',()=>{
  for(const count of [1,2,3,10,12,19,85,2000]){
    for(let i=0;i<count;i++){
      const angle=draw.wheelAngle(i,count);
      assert.equal(Math.floor((-angle%360)/360*count),i);
    }
  }
});

test('cards and capsules shuffle one copy of each movie, preserving the saved order',()=>{
  for(const count of [0,1,2,10,85]){
    const movies=Object.freeze(Array.from({length:count},(_,id)=>({id})));
    const hand=draw.shuffledMovies(movies);
    assert.notEqual(hand,movies);
    assert.equal(hand.length,count);
    assert.deepEqual(new Set(hand),new Set(movies));
  }
});

test('each capsule has a distinct position inside the machine, ordered for the arrow controls',()=>{
  for(const count of [0,1,2,6,7,9,10,11,13,30,85]){
    const slots=draw.capsuleSlots(count);
    assert.equal(slots.length,count);
    slots.forEach(({x,y,radius},i)=>{
      assert.ok(x-radius>=25&&x+radius<=575);
      assert.ok(y-radius>=100&&y+radius<=377);
      for(const other of slots.slice(0,i)){
        assert.ok(x>=other.x);
        assert.ok(Math.hypot(x-other.x,y-other.y)>=2*radius);
      }
    });
  }
});
