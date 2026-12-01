import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SUPABASE_AUTH_EMAIL_TEMPLATE_KEYS,
  SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH,
} from '../../lib/supabase/authEmailTemplates.js'

test('Supabase auth email templates include confirmation link placeholder', () => {
  for (const key of SUPABASE_AUTH_EMAIL_TEMPLATE_KEYS) {
    if (!key.startsWith('mailer_templates_')) continue
    assert.match(
      SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH[key],
      /\{\{\s*\.ConfirmationURL\s*\}\}/,
      `${key} must keep GoTrue confirmation URL token`
    )
  }
})

test('Supabase auth email templates use Chinese subjects for sign-up and recovery', () => {
  assert.match(SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH.mailer_subjects_confirmation, /[\u4e00-\u9fff]/)
  assert.match(SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH.mailer_subjects_recovery, /[\u4e00-\u9fff]/)
  assert.doesNotMatch(
    SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH.mailer_subjects_confirmation,
    /Confirm your email/i
  )
})