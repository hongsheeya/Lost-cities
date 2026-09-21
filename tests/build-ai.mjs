import {build} from 'esbuild';import {writeFileSync,mkdirSync} from 'node:fs';
await build({entryPoints:['src/game/ai.ts'],outfile:'.sites-runtime/ai/current.cjs',bundle:true,platform:'node',format:'cjs'});
mkdirSync('.sites-runtime/ai',{recursive:true});
await build({entryPoints:['src/game/planner.ts'],outfile:'.sites-runtime/ai/planner.cjs',bundle:true,platform:'node',format:'cjs'});
await build({entryPoints:['src/game/search.ts'],outfile:'.sites-runtime/ai/search.cjs',bundle:true,platform:'node',format:'cjs'});
await build({entryPoints:['tests/baselines/ai-v2.ts'],outfile:'.sites-runtime/ai/baseline.cjs',bundle:true,platform:'node',format:'cjs'});
await build({entryPoints:['src/game/engine.ts'],outfile:'.sites-runtime/ai/engine.cjs',bundle:true,platform:'node',format:'cjs'});
