import { readFileSync, writeFileSync } from 'node:fs'
import { insertEvaluation } from './lib/evaluation.mjs'

const source = readFileSync(new URL('site/index.html', import.meta.url), 'utf8')
writeFileSync(process.argv[2], insertEvaluation(source, false))
