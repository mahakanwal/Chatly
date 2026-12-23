import test from 'node:test';
import assert from 'node:assert/strict';
import { levels,trace,distance,hint } from '../src/utils/prism.js';

test('all 30 boards have valid cells and exactly the listed solutions',()=>{
  assert.equal(levels.length,30);
  levels.forEach((b,i)=>{
    const cells=[b.start,b.exit,...b.mirrors,...b.gems,...b.portals];
    assert.equal(cells.length,new Set(cells).size);
    assert.ok(cells.every(c=>c>=0&&c<b.size*b.size));
    assert.equal(b.start%b.size,0);
    assert.equal(trace(b,b.initial).won,false);
    assert.equal(distance(b.initial,b.solutions),1+Math.floor(i/5));
    for(let mask=0;mask<1<<b.mirrors.length;mask++){
      const result=trace(b,mask);
      assert.equal(result.won,b.solutions.includes(mask));
      if(result.won && i>=20)assert.ok(result.paths.length>1);
    }
  });
});
test('hints solve every board in par from the starting position',()=>{
  for(const b of levels){
    let mask=b.initial;
    for(let i=distance(mask,b.solutions);i>0;i--){
      const index=hint(b,mask);
      assert.ok(index>=0);
      mask^=1<<index;
      assert.equal(distance(mask,b.solutions),i-1);
    }
    assert.ok(trace(b,mask).won);
  }
});
