// tests/rls.smoke.ts
// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest'
import { createClient, SupabaseClient } from '@supabase/supabase-js'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

let anon: SupabaseClient
beforeAll(() => { anon = createClient(URL, ANON) })

describe('RLS — public read on spots', () => {
  it('anon can SELECT spots', async () => {
    const { data, error } = await anon.from('spots').select('id, name_en').limit(5)
    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
  })

  it('anon can SELECT spot_themes', async () => {
    const { data, error } = await anon.from('spot_themes').select('theme').limit(5)
    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
  })

  it('anon CANNOT INSERT into spots', async () => {
    const { error } = await anon.from('spots').insert({
      name_en: 'fake', name_ko: '가짜', region: 'jeju-si',
      location: 'POINT(126.5 33.4)' as unknown as never,
    } as never)
    expect(error).not.toBeNull()
  })
})
