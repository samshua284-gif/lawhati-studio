import assert from 'node:assert';
import {companyLine,RLI,FSI,PDI} from '../src/editor/companyLine.js';
const line=companyLine([{label:'العنوان:',value:'مكان'},{label:'الهاتف:',value:'+968 1234'},{label:'البريد:',value:'a@b.om'},{label:'الموقع:',value:'example.om'}]);
assert(line.startsWith(RLI+'العنوان: '+FSI+'مكان'+PDI+PDI),'address segment first, label then place');
assert(line.indexOf('العنوان:')<line.indexOf('مكان')&&line.indexOf('مكان')<line.indexOf('الهاتف:')&&line.indexOf('الهاتف:')<line.indexOf('+968'),'logical order matches text box');
assert.equal((line.match(new RegExp(RLI,'g'))||[]).length,4,'each segment RLI-isolated');
console.log('company-line bidi PASS');
