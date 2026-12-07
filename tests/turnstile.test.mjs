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

test('turnstile widget waits out a premature script error before giving up', async () => {
  const source = await readFile(new URL('../app/(site)/components/TurnstileChallenge.jsx', import.meta.url), 'utf8')
  assert.match(source, /turnstile\.ready/)
  assert.match(source, /RENDER_POLL_MS/)
  assert.match(source, /SCRIPT_ERROR_GRACE_MS/)
  assert.doesNotMatch(source, /next\/script/)
  assert.doesNotMatch(source, /setLoadFailed\(true\)[\s\S]{0,80}TURNSTILE_SCRIPT_ERROR/)
})

test('check-in asks for turnstile only after repeated attempts and places it above the calendar', async () => {
  const [checkinPage, checkinClient, checkinApi] = await Promise.all([
    readFile(new URL('../app/(site)/checkin/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/checkin/CheckinVisitClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/api/points/checkin/route.js', import.meta.url), 'utf8'),
  ])
  assert.match(checkinPage, /hasCheckedInToday/)
  assert.doesNotMatch(checkinPage, /runVisitCheckin/)
  assert.doesNotMatch(checkinPage, /经 Turnstile/)
  assert.match(checkinClient, /submitCheckin\(''\)/)
  assert.doesNotMatch(checkinClient, /phase: siteKey \? 'verifying'/)
  assert.doesNotMatch(checkinClient, /完成验证后即可签到/)
  const widgetAt = checkinClient.indexOf('<TurnstileChallenge')
  const calendarAt = checkinClient.indexOf('<CheckinMonthCalendar')
  assert.ok(widgetAt > 0 && calendarAt > widgetAt)
  assert.match(checkinApi, /if \(turnstileToken\) \{[\s\S]*verifyTurnstileToken/)
  assert.match(checkinApi, /assessCheckinChallenge/)
})