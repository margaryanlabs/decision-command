import {selfTest} from '../q035c/admission.mjs';
import {economicsTests} from '../q035d/economics.mjs';
import {tests} from '../q035e/portfolio.mjs';
import {runIntegrated,integrationTests} from './integrated.mjs';
console.log(JSON.stringify({admission:selfTest(),economics:economicsTests(),portfolio:tests(),integration:integrationTests(runIntegrated)},null,2));
