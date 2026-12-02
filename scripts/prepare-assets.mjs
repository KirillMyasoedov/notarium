import { cpSync, mkdirSync } from 'node:fs';
mkdirSync(new URL('../public/',import.meta.url), {recursive:true});
for(const dir of ['fonts','sounds']) cpSync(new URL(`../node_modules/mathlive/${dir}`,import.meta.url),new URL(`../public/mathlive-${dir}`,import.meta.url),{recursive:true});
