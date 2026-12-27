/** Short, local practice activities. Drafts and choices last for one run. */
import { useRef, useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './SchoolExamples.module.css'

type Locale = PropsLocale<'workbench'>

const senses = ['sight', 'sound', 'smell'] as const

function Rain({ t }: Locale) {
  const [sense, setSense] = useState<typeof senses[number]>('sight')
  const [drafts, setDrafts] = useState({ sight: '', sound: '', smell: '' })
  const words = drafts[sense].trim().replace(/[。.]+$/, '')
  return (
    <div className={css.lesson}>
      <div className={css.row}>
        {senses.map(id => (
          <button key={id} type="button" aria-pressed={id === sense} onClick={() => { setSense(id) }}>
            {t(`school.rain.${id}`)}
          </button>
        ))}
      </div>
      <div className={css.sample}>
        <svg viewBox="0 0 100 92" aria-hidden="true">
          <path stroke="#4a9dff" strokeWidth="3" strokeLinecap="round" d="M14 12l-4 9M33 7l-4 9m54-3-3 7m15 15-2 4M51 4v12" />
          <g transform="rotate(14 50 43)">
            <path fill="none" stroke="#356190" strokeWidth="5" strokeLinecap="round" d="M50 43v29a9 9 0 0 1-18 0" />
            <path fill="#ff9260" d="M4 54a46 41 0 0 1 92 0q-10-10-25 0-20-11-42 0Q13 44 4 54" />
            <path fill="#ffd15d" d="M29 54Q30 21 50 13q18 8 21 41-20-11-42 0" />
          </g>
        </svg>
        {t(`school.rain.${sense}.model`)}
      </div>
      <label className={css.prompt}>
        {t(`school.rain.${sense}.prompt`)}
        <input
          value={drafts[sense]} placeholder={t('school.rain.placeholder')}
          onChange={(event) => { setDrafts({ ...drafts, [sense]: event.currentTarget.value }) }}
        />
      </label>
      <div role="status" className={css.line}>
        {words ? t(`school.rain.${sense}.line`, { words }) : t('school.rain.hint')}
      </div>
    </div>
  )
}

type Drink = 'cocoa' | 'juice'
type Size = 'small' | 'large'
type Order =
  | { step: 'order' }
  | { step: 'size'; drink: Drink }
  | { step: 'place'; drink: Drink; size: Size }
  | { step: 'here' | 'away'; drink: Drink; size: Size }

function Cafe({ t }: Locale) {
  const [order, setOrder] = useState<Order>({ step: 'order' })
  const first = useRef<HTMLButtonElement>(null)
  const { step } = order
  const drink = order.step === 'order' ? 'cocoa' : order.drink
  const large = 'size' in order && order.size === 'large'
  const choices: { line: string; next: Order }[] = []
  let question: string
  if (order.step === 'order') {
    question = t('school.cafe.order')
    choices.push(
      { line: t('school.cafe.cocoa'), next: { step: 'size', drink: 'cocoa' } },
      { line: t('school.cafe.juice'), next: { step: 'size', drink: 'juice' } },
    )
  } else if (order.step === 'size') {
    question = t('school.cafe.size')
    choices.push(
      { line: t('school.cafe.small'), next: { step: 'place', drink, size: 'small' } },
      { line: t('school.cafe.large'), next: { step: 'place', drink, size: 'large' } },
    )
  } else if (order.step === 'place') {
    question = t('school.cafe.place')
    choices.push(
      { line: t('school.cafe.here'), next: { ...order, step: 'here' } },
      { line: t('school.cafe.away'), next: { ...order, step: 'away' } },
    )
  } else {
    question = t(`school.cafe.${order.step}.ready`, {
      drink: t(`school.cafe.item.${drink}`), size: t(`school.cafe.item.${order.size}`),
    })
    choices.push({ line: t('school.cafe.again'), next: { step: 'order' } })
  }
  return (
    <div className={css.lesson}>
      <div className={css.counter} role="status">
        <svg aria-hidden="true" viewBox="0 0 100 110">
          <ellipse cx="49" cy="98" rx="43" ry="6" fill="#86471e21" />
          <g transform={large ? undefined : 'translate(9 18) scale(.82)'}>
            {drink === 'cocoa' && (
              <>
                <path stroke="#dc7c51" fill="none" strokeWidth="9" d="M62 52h16a13 13 0 0 1 0 26H63" />
                <path fill="#ff9862" d="M10 39h62v30q0 29-31 29T10 69Z" />
                <ellipse cx="41" cy="39" rx="31" ry="8" fill="#ffcf9e" />
                <ellipse cx="41" cy="40" rx="26" ry="6" fill="#67372b" />
                <path fill="none" stroke="#ca8a66" strokeWidth="4" strokeLinecap="round" d="M31 24c-8-9 10-9 1-20m15 21c-5-6 8-9 4-17" />
                <path fill="#fff4e3" d="M41 81C10 59 36 55 41 65 46 55 72 59 41 81" />
              </>
            )}
            {drink === 'juice' && (
              <>
                <path fill="#c6f3ff" d="M14 25h67L73 97H22Z" />
                <path fill="#ffae34" d="M21 43h53L68 92H27Z" />
                <path fill="none" stroke="#f46b50" strokeWidth="6" d="M43 81 64 10H89" />
                <path fill="#fff4" d="M27 54h16v16H27zm21 19h14v14H48z" />
                <path fill="#8ecf60" d="M42 26Q13-9 5 12Q2 35 42 26" />
              </>
            )}
          </g>
        </svg>
        <div>
          <div className={css.title} lang="en">{question}</div>
          <div className={css.hint}>{t(`school.cafe.${step}.hint`)}</div>
        </div>
      </div>
      <div className={css.answers}>
        {choices.map(({ line, next }, index) => (
          <button
            type="button" key={index} ref={index === 0 ? first : undefined}
            lang={next.step === 'order' ? undefined : 'en'}
            onClick={() => {
              first.current?.focus({ preventScroll: true })
              setOrder(next)
            }}
          >
            {line}
          </button>
        ))}
      </div>
    </div>
  )
}

const cuts = [4, 6, 8]

function Pizza({ t }: Locale) {
  const [{ count, selected }, setPizza] = useState({ count: 4, selected: [] as number[] })
  const spread = 50 * Math.tan(Math.PI / count)
  const degrees = 360 / count
  const done = selected.length === count / 2
  let hint = t('school.pizza.done')
  if (selected.length < count / 2) hint = t('school.pizza.add')
  if (selected.length > count / 2) hint = t('school.pizza.remove')
  const amount = `${selected.length}/${count}`
  function toggle(number: number) {
    const next = selected.includes(number) ? selected.filter(n => n !== number) : [...selected, number]
    setPizza({ count, selected: next })
  }

  return (
    <div className={css.pizzaShop}>
      <div className={css.title}>{t('school.pizza.order', { goal: '1/2' })}</div>
      <div className={css.plate}>
        <div className={css.pizza}>
          {Array.from({ length: count }, (_, index) => (
            <button
              type="button" key={index} className={css.slice}
              aria-label={t('school.pizza.slice', { number: index + 1 })}
              aria-pressed={selected.includes(index)}
              style={{
                transform: `rotate(${degrees * index}deg)`,
                clipPath: `polygon(50% 50%, ${50 - spread}% 0, ${50 + spread}% 0)`,
              }}
              onClick={() => { toggle(index) }}
            >
              <svg aria-hidden="true" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="48" fill="#df8637" />
                <circle cx="50" cy="50" r="42" fill="#ffd15f" stroke="#c84e23" strokeWidth="2" />
                <circle cx="52" cy="18" r="6" fill="#e54c34" />
                <circle cx="46" cy="28" r="3" fill="none" stroke="#733f23" strokeWidth="2" />
                <path fill="#57a24b" d="M44 22q-10-8 1-10 6 4-1 10m8 10q-4-7 5-7 1 6-5 7" />
                {count === 4 && (
                  <>
                    <circle cx="67" cy="24" r="5" fill="#e54c34" />
                    <circle cx="33" cy="22" r="3" fill="none" stroke="#733f23" strokeWidth="2" />
                    <path fill="#57a24b" d="M61 31q6-3 4 2-4 6-8 3Z" />
                  </>
                )}
                <path fill="none" stroke="var(--wb-panel)" strokeWidth="1.4" d={`M${50 - spread} 0L50 50L${50 + spread} 0`} />
                {selected.includes(index) && (
                  <g transform={`rotate(${-degrees * index} 50 15)`}>
                    <circle cx="50" cy="15" r="8" fill="var(--wb-blue)" stroke="var(--wb-panel)" />
                    <path fill="none" stroke="var(--wb-panel)" strokeWidth="2.4" d="M46 15l3 3 6-7" />
                  </g>
                )}
              </svg>
            </button>
          ))}
        </div>
      </div>
      <div role="status" className={css.amount} data-done={done}>
        <span>{done ? `${amount} = 1/2` : amount}</span>
        {hint}
      </div>
      <div className={css.row}>
        {cuts.map(cut => (
          <button
            key={cut} type="button" aria-pressed={count === cut}
            onClick={() => { if (cut !== count) setPizza({ count: cut, selected: [] }) }}
          >
            {t('school.pizza.cut', { count: cut })}
          </button>
        ))}
      </div>
    </div>
  )
}

const dinosaurs = ['horns', 'plates', 'neck'] as const
type Dinosaur = typeof dinosaurs[number]

function Specimen({ dinosaur }: { dinosaur: Dinosaur }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 240 150" className={css.specimen}>
      <circle cx="120" cy="74" r="71" fill="#d3f1e8" />
      <ellipse cx="119" cy="133" rx="87" ry="5" fill="#10423733" />
      {dinosaur === 'horns' && (
        <>
          <path fill="#37827c" d="M63 89l3 39h22l-6-33m50-3 11 36h19l-8-39" />
          <path fill="#71cdac" d="M5 64q21 18 48 1 52-37 112 0l-12 38v30h-23l-5-26q-16 4-40-1l-4 27H58l5-32Q20 98 5 64" />
          <path fill="#46a58d" d="M76 54l14 22 5-28m7-1 15 23 3-22m6 1 8 19 7-14" />
          <path fill="#57b89c" d="M161 97q-30-8-30-27-12-11-4-20-9-16 6-18 0-15 17-9 15-12 22 6 14-4 15 14l-7 32Z" />
          <path fill="#ffebba" d="M180 60 205 11q2 25-10 51M214 81l12-19 1 25" />
          <path fill="#97e1b7" d="M160 89q-13-41 24-42 12 0 23 23l24 15-8 15h-38Z" />
          <path fill="#fff4d4" d="M158 63 181 8q6 34-10 57Z" />
          <path stroke="#214353" strokeWidth="3" fill="none" d="M205 89q10 5 22 1" />
          <circle cx="188" cy="69" r="4" fill="#172436" />
        </>
      )}
      {dinosaur === 'plates' && (
        <>
          <path fill="#fe885c" d="M46 76 41 56 58 49 71 65 66 73 59 41 78 25 94 46 93 71 87 34 111 11 129 36 122 74 126 33 152 21 163 47 142 76 166 48 183 45 185 72 169 85" />
          <path fill="#ffce69" d="M74 61 77 38 90 50 89 67m15-11 5-33 13 16-7 25m18-2 15-29 4 18-9 13m19 10 14-19 3 16-12 8" />
          <path fill="#ffebba" d="M13 79 4 51 26 82 21 48 36 79 42 58 45 83" />
          <path fill="#5d7eb3" d="M61 84v44h20l7-37m43 7 3 30h19l-8-39" />
          <path fill="#91b6ef" d="M4 71q19 11 61-6 60-39 109 6l26 22q30-4 35 19-27 11-51-7l-20-4 3 32h-22l-5-25q-18 5-41-1l-2 26H72l4-34Q27 99 4 71" />
          <path stroke="#4063a0" strokeWidth="6" strokeLinecap="round" d="M84 72v1m16-8v1m20-3v1m19 3v1m17 6v1" />
          <circle cx="215" cy="102" r="3" fill="#172436" />
        </>
      )}
      {dinosaur === 'neck' && (
        <>
          <path fill="#986baf" d="M74 101l-4 27h20l8-28m42-14 2 42h20l-6-43" />
          <path fill="#c49be5" d="M6 77q29 17 70 2 25-11 55-12 20-2 28-31 10-37 33-32 24 2 27 16-8 7-31 2-11 6-14 46-1 24-21 35l-2 30h-22l-2-30q-9 6-23 5l-2 25H80l3-31Q34 111 6 77Z" />
          <path fill="#f1c7de" d="M155 96q13-11 14-40 3-37 18-39 18 5 32 3-8 8-31 3-10 9-13 45-2 20-20 28" />
          <path fill="none" stroke="#9567ad" strokeWidth="7" strokeLinecap="round" d="M88 85h2m16-5h3m17-2h2m16-3h2m10-12h1m5-15h1" />
          <circle cx="194" cy="12" r="3" fill="#172436" />
        </>
      )}
    </svg>
  )
}

function Museum({ t }: Locale) {
  const [dinosaur, setDinosaur] = useState<Dinosaur>('horns')
  const [notes, setNotes] = useState(false)
  const page = dinosaurs.indexOf(dinosaur)
  const previous = dinosaurs[page - 1]
  const next = dinosaurs[page + 1]
  return (
    <div className={css.gallery}>
      <div className={css.slide} role="status">
        <Specimen dinosaur={dinosaur} />
        <div>
          <div className={css.kicker}>{t('school.dino.page', { page: page + 1, total: dinosaurs.length })}</div>
          <div className={css.title}>{t(`school.dino.${dinosaur}`)}</div>
          {t(`school.dino.${dinosaur}.fact`)}
          {notes && <div className={css.hint}>{t(`school.dino.${dinosaur}.tip`)}</div>}
        </div>
      </div>
      <div className={css.row}>
        <button type="button" disabled={!previous} onClick={() => { if (previous) setDinosaur(previous) }}>
          {t('school.dino.back')}
        </button>
        <button type="button" aria-pressed={notes} onClick={() => { setNotes(!notes) }}>
          {t('school.dino.notes')}
        </button>
        <button type="button" className={css.next} onClick={() => { setDinosaur(next ?? dinosaurs[0]) }}>
          {t(next ? 'school.dino.next' : 'school.dino.again')}
        </button>
      </div>
    </div>
  )
}

const planets = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const

function Orbit({ t }: Locale) {
  const [planet, setPlanet] = useState<typeof planets[number]>('earth')
  return (
    <div className={css.gallery}>
      <div className={css.slide} role="status">
        <div className={css.globe} data-planet={planet} aria-hidden="true">
          {planet === 'earth' && (
            <svg viewBox="0 0 100 100">
              <path fill="#7cce9d" d="M10 4 35 0 46 10 36 21 19 27 15 39 4 35 0 23Zm47 4 19-5 28 17-3 31-12-8-5 12-11-16-17-7-4-7-12 1 2-7 16 1 5-6ZM34 32l20 2 11 14 7 1-11 15-2 13-13 8-5-25-18-4-3-9Z" />
              <path fill="#edfcff" d="M20 0h60L64 6 41 5 28 9ZM15 97l26-4 13 2 12-5 21 10H12Z" />
              <path stroke="#fff8" strokeWidth="3" strokeLinecap="round" d="M51 17h32M8 31h21M4 68h31m-19 6h29m18-14h34" />
            </svg>
          )}
        </div>
        <div>
          <div className={css.kicker}>{t('school.orbit.number', { number: planets.indexOf(planet) + 1 })}</div>
          <div className={css.title}>{t(`school.orbit.${planet}`)}</div>
          {t(`school.orbit.${planet}.fact`)}
        </div>
      </div>
      <div className={css.planets}>
        {planets.map(id => (
          <button key={id} type="button" aria-pressed={id === planet} onClick={() => { setPlanet(id) }}>
            {t(`school.orbit.${id}`)}
          </button>
        ))}
      </div>
    </div>
  )
}

const examples = { writing: Rain, english: Cafe, math: Pizza, slides: Museum, space: Orbit }

/**
 * A different example mounts its own activity with fresh controls.
 * @param props - Running example and workbench translator.
 * @returns The local practice scene and its controls.
 */
export function SchoolExamples({ example, t }: { example: keyof typeof examples } & Locale) {
  const Activity = examples[example]
  return <div className={css.scene} data-lesson={example}><Activity t={t} /></div>
}
