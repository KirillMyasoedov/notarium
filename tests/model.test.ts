import { describe, expect, it } from 'vitest';
import { seedWorkspace, validateWorkspace, newBlock, blockText } from '../src/core/model';
describe('Portable workspace',()=>{
  it('round-trips every block type through JSON',()=>{const w=seedWorkspace();expect(validateWorkspace(JSON.parse(JSON.stringify(w)))).toEqual(w);});
  it('rejects unknown versions',()=>expect(()=>validateWorkspace({...seedWorkspace(),version:2})).toThrow());
  it('rejects duplicate document IDs',()=>{const w=seedWorkspace();w.notes.push(w.notes[0]);expect(()=>validateWorkspace(w)).toThrow();});
  it('rejects malformed drawing coordinates',()=>{const w=seedWorkspace();w.notes[0].blocks=[{id:'a',type:'drawing',shapes:[{id:'b',kind:'pen',points:[{x:NaN,y:1}],color:'#fff',width:1}]}];expect(()=>validateWorkspace(w)).toThrow();});
  it('rejects non-matrix cell data',()=>{const w=seedWorkspace();w.notes[0].blocks=[{id:'a',type:'math',source:'matrix_1,1',cells:[['a',1 as unknown as string]]}];expect(()=>validateWorkspace(w)).toThrow();});
  it('repairs dangling tabs and the active document',()=>{const w=seedWorkspace();w.tabs.push('gone');w.activeId='gone';const result=validateWorkspace(w);expect(result.activeId).toBe(w.notes[0].id);expect(result.tabs).toEqual([w.notes[0].id]);});
  it('creates independently editable blocks',()=>{const a=newBlock('text'),b=newBlock('text');expect(a.id).not.toBe(b.id);});
  it('indexes content rather than HTML markup',()=>expect(blockText({id:'a',type:'text',html:'<h2>Лекция</h2><p>Механика</p>'})).toContain('Механика'));
});
