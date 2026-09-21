import {build} from 'esbuild';
import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
mkdirSync('.sites-runtime/tests',{recursive:true});
for(const name of ['engine','rooms','ai-strategy','planner','strategy-v4'])await build({entryPoints:[`tests/${name}.test.ts`],outfile:`.sites-runtime/tests/${name}.test.cjs`,bundle:true,platform:'node',format:'cjs'});
const result=spawnSync(process.execPath,['--test','.sites-runtime/tests/engine.test.cjs','.sites-runtime/tests/rooms.test.cjs','.sites-runtime/tests/ai-strategy.test.cjs','.sites-runtime/tests/planner.test.cjs','.sites-runtime/tests/strategy-v4.test.cjs'],{stdio:'inherit'});process.exit(result.status??1);
