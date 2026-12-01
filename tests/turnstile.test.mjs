import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

import { getTurnstileHostnames, isTurnstileConfigured } from '../lib/auth/turnstile.js'

test('turnstile hostnames include production and local dev', () => {
  const hosts = getTurnstileHostnames()
  assert.equal(hosts.has('2aran.com'), true)
  assert.equal(hosts.has('localhost'), true)
})

test('turnstile is off until both site key and secret are set', () => {
  const previousPublic = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  const previousSecret = process.env.TURNSTILE_SECRET_KEY
  delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  delete process.env.TURNSTILE_SECRET_KEY
  assert.equal(isTurnstileConfigured(), false)
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'site-only'
  assert.equal(isTurnstileConfigured(), false)
  process.env.TURNSTILE_SECRET_KEY = 'secret'
  assert.equal(isTurnstileConfigured(), true)
  if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = previousPublic
  if (previousSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY
  else process.env.TURNSTILE_SECRET_KEY = previousSecret
})

test('turnstile widget waits for turnstile.ready before timing out', async () => {
  const source = await readFile(new URL('../app/(site)/components/TurnstileChallenge.jsx', import.meta.url), 'utf8')
  assert.match(source, /turnstile\.ready/)
  assert.match(source, /RENDER_POLL_MS/)
})

test('check-in wires turnstile before awarding points', async () => {
  const [checkinPage, checkinClient, checkinApi] = await Promise.all([
    readFile(new URL('../app/(site)/checkin/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/checkin/CheckinVisitClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/api/points/checkin/route.js', import.meta.url), 'utf8'),
  ])
  assert.match(checkinPage, /hasCheckedInToday/)
  assert.doesNotMatch(checkinPage, /runVisitCheckin/)
  assert.match(checkinClient, /TurnstileChallenge/)
  assert.match(checkinApi, /verifyTurnstileToken/)
})