'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const draw = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','draws.js'),'utf8'),draw);

test('every movie has exactly one ticket and lands inside its displayed wheel sector',()=>{
  for(const count of [0,1,2,3,12,13,19,85,100,2000]){
    const ranges=draw.wheelRanges(count);
    assert.equal(ranges.length,Math.min(12,count));
    let next=0;
    for(const {start,end} of ranges){
      assert.equal(start,next);
      assert.ok(end>start);
      for(let i=start;i<end;i++){
        const angle=draw.wheelAngle(i,count);
        const ticket=Math.floor((-angle%360)/360*count);
        assert.equal(ticket,i);
        assert.ok(ticket>=start&&ticket<end);
      }
      next=end;
    }
    assert.equal(next,count);
  }
});

test('mystery cards use distinct movies and handle short lists',()=>{
  for(const count of [0,1,2,3,4,85]){
    const hand=draw.dealTickets(count);
    assert.equal(hand.length,Math.min(3,count));
    assert.equal(new Set(hand).size,hand.length);
    assert.ok(hand.every(i=>Number.isInteger(i)&&i>=0&&i<count));
  }
});
