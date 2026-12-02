import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { mathLatex, matrixSize, resizeMatrix, matrixLatex, parseMath } from '../src/core/math';
describe('Natural math syntax',()=>{
  it('creates a structured fraction with grouped numerator',()=>{
    const ast=parseMath('{a+b}/x');
    expect(ast.kind).toBe('sequence');
    expect(mathLatex('{a+b}/x')).toBe('\\frac{{a + b}}{x}');
  });
  it('combines lower and upper scripts without nesting',()=>expect(mathLatex('x_i^2')).toBe('x_{i}^{2}'));
  it('recognizes complete identifiers and preserves literal text',()=>{
    expect(mathLatex('alpha alphabet "alpha"')).toBe('\\alpha \\mathit{alphabet} \\text{alpha}');
  });
  it('renders indexed roots and nested fractions',()=>{
    expect(mathLatex('sqrt_3(x)')).toBe('\\sqrt[3]{x}');
    expect(mathLatex('sqrt(a/b)')).toBe('\\sqrt{\\frac{a}{b}}');
  });
  it.each(['a/b','y = {a+b}/x','x_i^2','sqrt(x)','sqrt_3(x)','alpha + beta','sin(x)','vec(F)','hat(x)','dot(x)','int_0^t(f(x) dx)','sum_{i=0}^n(x_i)','lim_{x->0}(sin(x)/x)','partial(y)/partial(x)','inf','f(x)','"alpha"'])('produces valid KaTeX for %s',source=>{
    expect(()=>katex.renderToString(mathLatex(source),{throwOnError:true})).not.toThrow();
  });
  it.each(['','a/','sqrt(','"unfinished','x_','int_0^','{a+b'])('accepts intermediate input: %s',s=>expect(()=>mathLatex(s)).not.toThrow());
  it('escapes special characters in literal strings',()=>expect(()=>katex.renderToString(mathLatex('"a % b & c"'),{throwOnError:true})).not.toThrow());
});
describe('Matrix structure',()=>{
  it('recognizes dimensions with limits',()=>{expect(matrixSize('matrix_3,4')).toEqual([3,4]);expect(matrixSize('matrix_999,0')).toEqual([12,1]);expect(matrixSize('matrix')).toBeNull();});
  it('keeps compatible cells after a resize',()=>{const old=[['a','b'],['c','d']];expect(resizeMatrix(old,3,1)).toEqual([['a'],['c'],['']]);expect(old).toEqual([['a','b'],['c','d']]);});
  it('renders cell expressions as math',()=>{const latex=matrixLatex([['a/b','x^2'],['alpha','']]);expect(()=>katex.renderToString(latex,{throwOnError:true})).not.toThrow();});
});
