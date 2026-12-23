'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const draw = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','draw-games.js'),'utf8'),draw);

test('each movie stops at the pointer in its own equal slice',()=>{
  for(const count of [1,2,3,10,12,19,39,85,2000]){
    for(let i=0;i<count;i++){
      const angle=draw.wheelAngle(i,count);
      assert.equal(Math.floor((-angle%360)/360*count),i);
      for(const reduced of [true,false]){
        const start=draw.wheelAngle(count-1,count);
        const finish=draw.spinAngle(start,angle,1,reduced);
        assert.equal(draw.wheelIndex(finish,count),i);
      }
    }
  }
});

test('both controls spin before revealing a winner even with reduced motion',()=>{
  let frame,angle;
  const center={}, play={}, message={getBoundingClientRect:()=>({bottom:0})};
  const nodes={
    'draw-stage':{querySelector:()=>center}, 'draw-play':play, 'draw-message':message,
    'draw-rotor':{querySelectorAll:()=>[],setAttribute:(_,v)=>{angle=Number(v.slice(7,-1))}}
  };
  const controls={classList:{toggle(){}}};
  const game=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','draw-games.js'),'utf8')+'\ndrawGame',{
    window:{matchMedia:()=>({matches:true}),innerHeight:900},
    document:{removeEventListener(){},querySelectorAll:()=>[],querySelector:()=>null},
    $:id=>nodes[id]||controls,h:String,posterUrl:()=>'',cancelAnimationFrame(){},
    requestAnimationFrame:callback=>{frame=callback}
  });
  const movies=Array.from({length:39},(_,i)=>({id:i,title:'Movie '+i}));
  game.start('wheel',movies);
  for(const button of [center,play]){
    button.onclick();
    frame(0);
    const start=angle;
    frame(500);
    assert.ok(angle>start);
    assert.ok(play.disabled&&center.disabled);
    frame(4000);
    assert.ok(!play.disabled&&!center.disabled);
    const index=Math.floor(((360-angle%360)%360)*movies.length/360);
    assert.ok(message.innerHTML.includes(`<strong>Movie ${index}</strong>`));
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
