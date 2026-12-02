import { describe, expect, it } from 'vitest';
import { compileFunction, sampleFunction } from '../src/core/plot';
describe('Safe function plots',()=>{
  it('evaluates numerical functions independently of typography',()=>expect(compileFunction('sin(x) + 2').evaluate({x:0})).toBe(2));
  it('samples a visible curve',()=>{const r=sampleFunction('cos(x)',-3.14,3.14);expect(r.error).toBeUndefined();expect(r.paths.length).toBeGreaterThan(0);expect(r.paths[0]).toContain('M45.00');});
  it('breaks paths at asymptotes',()=>{const r=sampleFunction('1/x',-2,2);expect(r.paths.length).toBeGreaterThan(1);expect(r.paths.join('')).not.toContain('Infinity');});
  it.each(['a=2','import("x")','x[1]','[1,2]','evaluate("2+2")','unknown(x)','x; x'])('rejects non-numeric or unsafe input %s',s=>expect(()=>compileFunction(s)).toThrow());
  it('reports an invalid domain instead of drawing bogus data',()=>expect(sampleFunction('sin(x)',2,1).error).toBeTruthy());
});
