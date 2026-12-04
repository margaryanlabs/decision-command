import {test} from 'node:test';
import assert from 'node:assert/strict';
import {answerBlocks} from './answer-blocks.mjs';
test('financial table retains signs, precision and receipt markers',()=>{const id='a'.repeat(64);const rows=answerBlocks('## Risk\n\n| Metric | Value |\n| --- | ---: |\n| Drawdown | -12.35% ['+id+'] |\n| Return | +0.00% |');assert.deepEqual(rows,[{kind:'heading',level:2,text:'Risk'},{kind:'table',columns:['Metric','Value'],rows:[['Drawdown','-12.35% ['+id+']'],['Return','+0.00%']]}])});
test('lists and fenced code keep text with no interpretation of code',()=>{assert.deepEqual(answerBlocks('3. First\n4. Second\n\n- Risk\n- Evidence\n\n~~~js\n<img src=x>\n~~~'),[{kind:'list',ordered:true,start:3,items:['First','Second']},{kind:'list',ordered:false,start:null,items:['Risk','Evidence']},{kind:'code',text:'<img src=x>'}])});
test('malformed tables, raw HTML and URLs stay literal',()=>{const text='<script>alert(1)</script>\n[link](javascript:alert(1))\n| a | b |\n| --- | --- |\n| only one |';assert.deepEqual(answerBlocks(text).map(x=>x.text).join('\n'),text)});
test('unclosed fences preserve original financial text',()=>{assert.deepEqual(answerBlocks('~~~\nprice: 100'),[{kind:'paragraph',text:'~~~\nprice: 100'}]);assert.deepEqual(answerBlocks('   '),[])});

test('nonconsecutive source numbering is not silently renumbered',()=>{assert.deepEqual(answerBlocks('2. First\n7. Seventh'),[{kind:'list',ordered:true,start:2,items:['First']},{kind:'list',ordered:true,start:7,items:['Seventh']}])});
