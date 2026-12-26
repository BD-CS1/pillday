import {build} from 'esbuild'
import {mkdir,readFile,writeFile,cp} from 'node:fs/promises'
await mkdir('www',{recursive:true})
await cp('docs','www',{recursive:true})
const index=await readFile('docs/index.html','utf8')
await writeFile('www/index.html',index.replace('<script src="icons.js">','<script src="bridge.js"></script><script src="icons.js">'))
await build({entryPoints:['bridge.js'],bundle:true,format:'iife',target:['chrome90','safari15'],outfile:'www/bridge.js'})

