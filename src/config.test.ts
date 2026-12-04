import * as fs from 'node:fs'
import * as os from 'node:os'
import path from 'node:path'
import { loadConfig } from './config'

/**
 * Builds a minimal config with stages of the given names.
 * @param names Stage names
 * @returns An object equivalent to config.json
 */
function buildConfig(names: string[]): { stages: Record<string, unknown>[] } {
  return {
    stages: names.map((name) => ({
      name,
      source: '/tmp/source',
      dest: '/tmp/dest',
      chezmoiNaming: false,
      mirror: false,
      managed: ['**'],
      ignore: [],
      protected: [],
      transforms: [],
    })),
  }
}

describe('loadConfig stage name validation', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-config-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  /**
   * Writes the config to a temp directory and loads it.
   * @param names Stage names
   * @returns The loaded config
   */
  function load(names: string[]): ReturnType<typeof loadConfig> {
    const configPath = path.join(tmpDir, 'config.json')
    fs.writeFileSync(configPath, JSON.stringify(buildConfig(names)))
    return loadConfig(configPath)
  }

  test('accepts valid stage names', () => {
    const config = load(['dotfiles-to-claude', 'claude-to-claude-work'])
    expect(config.stages.map((s) => s.name)).toEqual([
      'dotfiles-to-claude',
      'claude-to-claude-work',
    ])
  })

  test.each([
    ['', 0],
    ['.', 0],
    ['..', 0],
    ['a/b', 0],
    [String.raw`a\b`, 0],
    ['.hidden', 0],
    ['with space', 0],
  ])('rejects invalid stage name %j', (name, index) => {
    expect(() => load([name])).toThrow(
      `Invalid config: stages[${index}].name "${name}" must match ^[A-Za-z0-9_][A-Za-z0-9._-]*$`
    )
  })

  test('rejects a duplicated stage name, reporting the second occurrence', () => {
    expect(() => load(['stage-a', 'stage-b', 'stage-a'])).toThrow(
      'Invalid config: stages[2].name "stage-a" is duplicated'
    )
  })
})

describe('loadConfig transform op validation', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-config-ops-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  /**
   * Writes a config whose single transform has the given ops and loads it.
   * @param ops Raw ops array
   * @returns The loaded config
   */
  function loadWithOps(ops: unknown[]): ReturnType<typeof loadConfig> {
    const config = buildConfig(['stage-a'])
    config.stages[0].transforms = [{ path: 'settings.json', type: 'json', ops }]
    const configPath = path.join(tmpDir, 'config.json')
    fs.writeFileSync(configPath, JSON.stringify(config))
    return loadConfig(configPath)
  }

  const location = 'stages[0].transforms[0].ops[0]'
  const opNameMessage = `Invalid config: ${location}.op must be "remove", "set" or "merge"`

  test('accepts valid remove, set and merge ops', () => {
    const ops = [
      { op: 'remove', pointer: '/a' },
      { op: 'set', pointer: '/b', value: null },
      { op: 'merge', value: { c: 1 } },
    ]
    expect(loadWithOps(ops).stages[0].transforms[0].ops).toEqual(ops)
  })

  test.each([
    [{ op: 'remvoe', pointer: '/a' }, `${opNameMessage} (got "remvoe")`],
    [{ pointer: '/a' }, `${opNameMessage} (got undefined)`],
    [null, `Invalid config: ${location} must be an object`],
    [[], `Invalid config: ${location} must be an object`],
    [{ op: 'remove' }, `Invalid config: ${location}.pointer must be a string`],
    [
      { op: 'set', pointer: 1, value: 1 },
      `Invalid config: ${location}.pointer must be a string`,
    ],
    [
      { op: 'set', pointer: '/a' },
      `Invalid config: ${location}.value is required`,
    ],
    [
      { op: 'merge', value: null },
      `Invalid config: ${location}.value must be an object`,
    ],
    [
      { op: 'merge', value: [] },
      `Invalid config: ${location}.value must be an object`,
    ],
    [
      { op: 'merge', value: 'x' },
      `Invalid config: ${location}.value must be an object`,
    ],
  ])('rejects %j', (op, message) => {
    expect(() => loadWithOps([op])).toThrow(message)
  })

  test('rejects an invalid op that follows a valid one, reporting its index', () => {
    expect(() => loadWithOps([{ op: 'remove', pointer: '/a' }, null])).toThrow(
      'Invalid config: stages[0].transforms[0].ops[1] must be an object'
    )
  })
})
