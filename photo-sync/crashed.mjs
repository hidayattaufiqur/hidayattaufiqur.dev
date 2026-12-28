// Uses nothing from node_modules, so it still works when a broken install is the reason for the crash.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const { message } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'config.json'), 'utf8'))
const text = 'The daily photo check crashed. The details are in the server log: journalctl -u site-photos'
execFileSync('hermes', ['send', '--to', message.to, '--subject', message.subject, '--quiet', text], { stdio: 'inherit' })
