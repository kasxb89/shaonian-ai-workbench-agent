import { expect, test } from 'vitest'
import { parseParts, studioPrompt } from '../src/parts.ts'

const image = '<svg viewBox="0 0 512 512"><g transform="rotate(5)"><circle cx="220" cy="240" r="90" fill="#fe7722"/></g></svg>'
const scene = '<svg viewBox="0 0 1024 640"><rect width="1024" height="640" fill="#abc"/></svg>'
const path = '[[0,50],[25,35],[50,50],[75,65],[100,50]]'
const audio = '[["triangle",0,160,350,490,0.15],["noise",150,70,650,400,0.02]]'
const set = ['@@IMAGE 果果', image, '@@SCENE 夏日', scene, '@@PATH 波浪', path, '@@AUDIO 噗', audio].join('\n')

test('produces an atomic, editable set and accepts the same drawing on a single request', () => {
  expect(parseParts(set, 'all', 'zh')).toEqual([
    { kind: 'image', name: '果果', source: image },
    { kind: 'scene', name: '夏日', source: scene },
    { kind: 'path', name: '波浪', source: path },
    { kind: 'audio', name: '噗', source: audio },
  ])
  expect(parseParts('@@SCENE Summer\r\n```svg\r\n' + scene + '\r\n```', 'scene', 'en'))
    .toEqual([{ kind: 'scene', name: 'Summer', source: scene }])
  expect(parseParts(image, 'image', 'en')).toEqual([{ kind: 'image', name: 'New character', source: image }])
  expect(parseParts(path, 'path', 'zh')).toEqual([{ kind: 'path', name: '新动作', source: path }])
  expect(studioPrompt('all', 'zh')).toContain('@@SCENE')
  expect(studioPrompt('audio', 'en')).not.toContain('@@PATH')
})

test('accepts inline payloads and typographic quotes while validating every part', () => {
  const inline = [
    '@@IMAGE — 小兔', image, '@@SCENE 森林 ' + scene,
    '@@PATH — [10,72],[28,54],[40,72]', '@@AUDIO — [[“sine”,0,90,180,90,0.35]]',
  ].join('\n')
  const parts = parseParts(inline, 'all', 'zh')
  expect(parts.map(part => part.name)).toEqual(['小兔', '森林', '新动作', '新音效'])
  expect(parts[2]?.source).toBe('[[10,72],[28,54],[40,72]]')
  expect(parts[3]?.source).toBe('[["sine",0,90,180,90,0.35]]')
  expect(parseParts(inline.replace('[10,72]', '[10,102]'), 'all', 'zh').map(part => part.kind)).toEqual(['image', 'scene', 'audio'])
})

test('refuses off-topic, duplicate, incomplete or unsafe sets', () => {
  for (const invalid of [
    '@@UNSAFE', 'intro\n' + set, set.slice(0, set.indexOf('@@PATH')), set + '\n@@IMAGE 重复\n' + image,
    set.replace('@@IMAGE', '@@SCENE'), set.replace('果果', '星'.repeat(31)), set.replace('夏日', '<img>'),
    set.replace('夏日', 'example@school.com'),
  ]) expect(() => parseParts(invalid, 'all', 'zh')).toThrow()
})

test('keeps valid siblings of a rejected payload but never returns the rejected data', () => {
  const incomplete = set.replace(path, '[[50,50]]').replace(audio, '[]').replace(image, '<script/>')
  expect(parseParts(incomplete, 'all', 'zh')).toEqual([{ kind: 'scene', name: '夏日', source: scene }])
})

test('converts a pixel axis and accepts only known bare waveform names', () => {
  const route = '[[32,78],[256,50],[512,75],[864,45]]'
  const sound = '[[sine,0,110,160,90,0.18],[triangle,180,80,220,110,0.12]]'
  const result = parseParts(set.replace(path, route).replace(audio, sound), 'all', 'zh')
  expect(result[2]?.source).toBe('[[3.125,78],[25,50],[50,75],[84.375,45]]')
  expect(result[3]?.source).toBe('[["sine",0,110,160,90,0.18],["triangle",180,80,220,110,0.12]]')
  expect(() => parseParts(sound.replace('sine', 'sine()'), 'audio', 'zh')).toThrow()
  expect(() => parseParts(route.replace('864', '1200'), 'path', 'zh')).toThrow()
})

test('keeps independent shapes when a decorative stroke is incomplete', () => {
  const rows = [
    'CIRCLE #CDEAFF 512 160 60',
    'PATH #0f4370 M 0 260 Q 512 40 1024 260 L 1024 640 L 0 640 Z',
    'STROKE #ffffff 5 M 160 200 Q 173',
    'STROKE #ffd783 3 M 60 70 Q 68 100 75 80',
    'POLYGON #168080 150,580 220,90 290,580',
    'ELLIPSE #76ffa8 256 180 20 12',
    'RECT #385461 0 460 180 60 12',
  ].join('\n')
  const drawing = parseParts('@@SCENE 湖畔\nBG #021042\n' + rows, 'scene', 'zh')[0]?.source
  expect(drawing).toContain('viewBox="0 0 1024 640"')
  expect(drawing).toContain('height="640" fill="#021042"')
  expect(drawing).toContain('stroke="#ffd783"')
  expect(drawing).not.toContain('#ffffff')
  expect(drawing).toContain('<polygon')
  const hero = parseParts('@@IMAGE 小兔\n' + rows, 'image', 'zh')[0]?.source
  expect(hero).toContain('viewBox="0 0 512 512"')
  expect(() => parseParts('@@IMAGE A\n' + rows + '\n<script/>', 'image', 'en')).toThrow()
  expect(() => parseParts('BG #202546\nCIRCLE #fff 52 64 2', 'scene', 'en')).toThrow()
})

test('uses the generated sky color and keeps curves with an implicit starting point', () => {
  const layers = ['CIRCLE #FFF3C4 820 110 64', 'ELLIPSE #40377E 512 320 620 180', 'PATH #30275F 0 500 Q 200 350 430 470 Z']
  const scene = parseParts(['@@SCENE 月光林', '#241E56', ...layers].join('\n'), 'scene', 'zh')[0]
  expect(scene?.source).toContain('width="1024" height="640" fill="#241E56"')
  expect(scene?.source).toContain('M 0 500 Q 200 350 430 470 Z')
  expect(parseParts(layers.join('\n'), 'scene', 'zh')[0]?.source).toContain('width="1024" height="640" fill="#30275F"')
})

test('accepts only finite, bounded points and synthesis instructions', () => {
  for (const invalid of ['[[0,0],[1,101]]', '[[0,1],[1,-1]]', '[[0,1],[1,1e999]]', '[[0,0],[1,"2"]]', '[null,{}]']) {
    expect(() => parseParts(invalid, 'path', 'en')).toThrow()
  }
  for (const invalid of [
    '[["noise",0,10,440,440,1.1]]', '[["sine",2001,1000,440,440,1]]', '[["noise",0,9,440,440,1]]',
    '[["square",0,10,19,440,0.2]]', '[["sawtooth",0,10,440,10001,0.2]]', '[["voice",0,10,440,440,0.5]]',
    JSON.stringify(Array(25).fill(['sine', 0, 100, 440, 220, 0.2])),
  ]) expect(() => parseParts(invalid, 'audio', 'en')).toThrow()
})

test('excludes executable content, external resources, malformed XML and oversized drawings', () => {
  for (const invalid of [
    image.replace('512', '640'), image + image, image.replace('</g>', '</svg>'), image.replace('rotate(5)', 'url(#bad)'),
    image.replace('<circle', '<circle onload="alert(1)"'), image.replace('#fe7722', 'url(https://example.org/)'),
    image.replace('fill=', 'fill="none" fill='), image.replace('#fe7722', '&#35;fff'), '<!DOCTYPE svg>' + image,
    ...['<script/>', '<text/>', '<image/>', '<use/>', '<svg/>', 'hello', '<g/>'.repeat(400),
      '<g>'.repeat(17) + '</g>'.repeat(17), '<!--' + 'x'.repeat(65536) + '-->'].map(value => image.replace('</svg>', value + '</svg>')),
  ]) expect(() => parseParts('@@IMAGE A\n' + invalid, 'image', 'en')).toThrow()
})
