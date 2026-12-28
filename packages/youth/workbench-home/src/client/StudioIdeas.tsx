/** Illustrated idea capsules and the guided companion. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { IconRefreshOutlineRegular, IconSparkleMedium } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { VoiceInput } from './StudioAssets.tsx'
import { animalArt } from './studio-game.ts'
import { capsules, drawnIdea, loadBuddy, shuffleCapsules, type BuddyProfile, type Draw } from './studio-ideas.ts'
import type { StudioIdea, StudioKind } from './studio-types.ts'
import css from './StudioIdeas.module.css'

type Locale = PropsLocale<'workbench'>
type IdeaProps = Locale & { onIdea: (idea: StudioIdea) => void }
type BuddyProps = Locale & {
  title: string
  kind: StudioKind
  scope: string
  onSuggest: (prompt: string) => void
  onAsk: (prompt: string) => void
}

function CapsuleArt({ part, index }: { part: keyof Draw; index: number }) {
  if (part === 'hero') return <img className={css.capsuleArt} alt="" src={'data:image/svg+xml,' + encodeURIComponent(animalArt(index))} />
  const item = capsules[part][index]
  return (
    <svg className={css.capsuleArt} viewBox="0 0 80 80" aria-hidden="true">
      {item === 'space' && <>
        <circle cx="40" cy="40" r="24" fill="#8d78ed" />
        <path d="M18 34q20 9 41-9M24 56q21 2 39-11" fill="none" stroke="#cbb4ff" strokeWidth="5" />
        <path d="M14 42C-21 84 101 25 63 30" stroke="#ffce60" strokeWidth="6" fill="none" strokeLinecap="round" />
        <circle cx="66" cy="13" r="5" fill="#ffd65c" />
      </>}
      {item === 'ocean' && <>
        <path d="M6 50Q32 5 64 30Q41 29 46 47Q50 57 74 48Q39 86 6 50" fill="#18add6" />
        <path d="M29 29q18-15 36 3q-22-3-25 9" stroke="#fff" strokeWidth="5" fill="none" />
        <circle cx="49" cy="11" r="5" fill="#62cdfa" /><circle cx="63" cy="16" r="3" fill="#62cdfa" />
      </>}
      {item === 'woods' && <>
        <path d="M48 19l-19 40h38z" fill="#37ba9e" /><path d="M30 51v16" stroke="#926040" strokeWidth="7" />
        <path d="M30 9L9 42h10L6 57h48L41 42h10z" fill="#139673" />
      </>}
      {item === 'snow' && <>
        <path d="M5 64L35 10l14 23 8-12 19 43z" fill="#69a8ff" />
        <path d="M21 35L35 10l14 23 8-12 9 20-14-5-7 7-12-11-8 8z" fill="white" />
      </>}
      {item === 'desert' && <>
        <circle cx="23" cy="25" r="14" fill="#ffac41" />
        <path d="M48 63V20M48 39Q32 42 33 28M48 47Q63 50 63 34" fill="none" stroke="#38a56a" strokeWidth="8" strokeLinecap="round" />
        <path d="M4 57q18-15 40-3t31 1v12H4z" fill="#efad5d" />
      </>}
      {item === 'sky' && <>
        <circle cx="52" cy="28" r="18" fill="#ffbd37" />
        <path d="M20 61C2 62 0 35 19 34C24 7 58 21 54 36C75 34 75 61 61 61Z" fill="#fff" />
      </>}
      {item === 'melon' && <g transform="rotate(-15 40 40)">
        <path d="M6 28h68a34 34 0 0 1-68 0" fill="#239c62" />
        <path d="M11 28h58a29 29 0 0 1-58 0" fill="#f65267" stroke="#e9ffbd" strokeWidth="3" />
        <path d="M25 35l2 4m12-1v6m15-9-2 4" stroke="#452644" strokeWidth="3.5" strokeLinecap="round" />
      </g>}
      {item === 'star' && <path d="M40 10l10 19 22 3-16 15 4 22-20-11-20 11 4-22L8 32l22-3z" fill="#ffbd30" />}
      {item === 'light' && <>
        <path d="M40 7v63" stroke="#a44448" strokeWidth="5" /><rect x="15" y="17" width="50" height="42" rx="17" fill="#ef5358" />
        <ellipse cx="40" cy="38" rx="12" ry="21" fill="#ff994d" /><path d="M25 17h30M25 59h30" stroke="#eeb12f" strokeWidth="7" />
      </>}
      {item === 'key' && <g stroke="#e99c22" strokeWidth="9" fill="none" strokeLinecap="round">
        <circle cx="27" cy="29" r="15" /><path d="M39 40l24 24 6-7m-17-4 8-8" />
      </g>}
      {item === 'drop' && <>
        <path d="M40 7C29 26 16 36 16 46a24 24 0 0 0 48 0C64 36 51 26 40 7" fill="#389bff" />
        <path d="M26 46q0 8 7 11" stroke="white" strokeWidth="5" strokeLinecap="round" fill="none" />
      </>}
      {item === 'apple' && <>
        <path d="M40 31q-1-22 19-22Q58 25 40 25" fill="#299c65" /><path d="M39 32l-6-17" stroke="#8e5637" strokeWidth="4" />
        <path d="M40 28C6 11 6 71 33 68q7-3 14 0C73 71 74 11 40 28" fill="#fa5365" />
        <ellipse cx="26" cy="39" rx="4" ry="7" fill="#ffb5b0" />
      </>}
    </svg>
  )
}

/**
 * Let children draw an idea and change just one ingredient at a time.
 * @param props - Labels and the callback that creates a playable scene.
 * @returns Three illustrated capsules and the current question.
 */
export function StudioIdeas({ t, onIdea }: IdeaProps) {
  const [draw, setDraw] = useState<Draw>({ hero: 0, place: 0, goal: 0 })
  const idea = drawnIdea(t, draw)
  const { hero, place, goal } = idea
  return (
    <section className={css.pane} aria-label={t('capsule.title')}>
      <h3 className={css.heading}>{t('capsule.title')}</h3>
      <p className={css.muted}>{t('capsule.hint')}</p>
      <div className={css.capsules}>
        {(['hero', 'place', 'goal'] as const).map(part => (
          <button type="button" key={part} className={css.capsule} data-part={part}
            aria-label={t('capsule.swap', { part: t(`capsule.${part}`), value: idea[part] })}
            onClick={() => { setDraw(shuffleCapsules(draw, part)) }}>
            <span className={css.part}>{t(`capsule.${part}`)}</span>
            <CapsuleArt part={part} index={draw[part]} />
            <span>{idea[part]}</span>
          </button>
        ))}
      </div>
      <p className={css.question} aria-live="polite">{t('capsule.question', { hero, place, goal })}</p>
      <button type="button" className={css.plain} onClick={() => { setDraw(shuffleCapsules(draw)) }}>
        <IconRefreshOutlineRegular size={18} />{t('capsule.shuffle')}
      </button>
      <button type="button" className={css.primary} onClick={() => { onIdea(idea) }}>
        <IconSparkleMedium size={18} />{t('capsule.make')}
      </button>
    </section>
  )
}

function BuddyAvatar({ look }: Pick<BuddyProfile, 'look'>) {
  const trim = { pilot: '#3575f2', kitty: '#a772ed', sprout: '#14af91' }[look]
  return (
    <svg className={css.avatar} viewBox="0 0 96 96" aria-hidden="true">
      <ellipse cx="48" cy="87" rx="24" ry="4" fill={trim} opacity=".2" />
      <g className={css.bob}>
        {look === 'pilot' && <>
          <path d="M48 33V17" stroke={trim} strokeWidth="4" /><circle cx="48" cy="13" r="7" fill="#ffb32c" />
          <rect x="6" y="38" width="84" height="23" rx="9" fill={trim} />
        </>}
        {look === 'kitty' && <path d="M14 46l5-34 23 17h12l23-17 5 34" fill={trim} />}
        {look === 'sprout' && <path d="M48 33Q16 28 22 8Q40 6 48 21Q55 7 72 10Q71 30 48 33" fill="#4ac678" />}
        <rect x="29" y="54" width="38" height="26" rx="12" fill={trim} />
        <path d="M44 73h8" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <rect x="14" y="25" width="68" height="43" rx="20" fill="#fff" stroke={trim} strokeWidth="3" />
        <rect x="21" y="33" width="54" height="29" rx="14" fill="#182f5d" />
        <path d="M34 44v6m28-6v6" stroke="#8ef6ff" strokeWidth="5" strokeLinecap="round" />
        <path d="M44 50q4 6 8 0" stroke="white" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}

function BuddyDress({ t, profile, cancel, save }: Locale & {
  profile: BuddyProfile
  cancel: () => void
  save: (next: BuddyProfile) => void
}) {
  const [next, setNext] = useState(profile)
  return (
    <form className={css.pane} onSubmit={(event) => {
      event.preventDefault()
      if (next.name.trim()) save({ ...next, name: next.name.trim() })
    }}>
      <div className={css.top}><BuddyAvatar look={next.look} />
        <label className={css.field}>{t('buddy.rename')}
          <input value={next.name} maxLength={16} onChange={(event) => { setNext({ ...next, name: event.target.value }) }} />
        </label>
      </div>
      <div className={css.options} role="group" aria-label={t('buddy.look')}>
        {(['pilot', 'sprout', 'kitty'] as const).map(look => (
          <button type="button" key={look} className={css.choice} aria-pressed={next.look === look}
            onClick={() => { setNext({ ...next, look }) }}>
            <BuddyAvatar look={look} />{t(`buddy.${look}`)}
          </button>
        ))}
      </div>
      <h4 className={css.sub}>{t('buddy.voice')}</h4>
      <div className={css.options} role="group" aria-label={t('buddy.voice')}>
        {(['gentle', 'bright', 'deep'] as const).map(voice => (
          <button type="button" key={voice} className={css.choice} aria-pressed={next.voice === voice}
            onClick={() => { setNext({ ...next, voice }) }}>{t(`buddy.${voice}`)}</button>
        ))}
      </div>
      <button type="submit" className={css.primary} disabled={!next.name.trim()}>{t('buddy.save')}</button>
      <button className={css.plain} type="button" onClick={cancel}>{t('buddy.cancel')}</button>
    </form>
  )
}

function Reader({ t, text, voice }: Locale & Pick<BuddyProfile, 'voice'> & { text: string }) {
  const active = useRef<SpeechSynthesisUtterance | null>(null)
  const [talking, setTalking] = useState(false)
  const [failed, setFailed] = useState(false)
  const stop = useCallback(() => {
    if (!active.current) return
    active.current = null
    window.speechSynthesis.cancel()
  }, [])
  useEffect(() => stop, [stop])
  const speak = () => {
    if (active.current) {
      stop()
      setTalking(false)
      return
    }
    try {
      const speech = window.speechSynthesis
      const language = t('buddy.lang')
      // Student text is read with a device voice only.
      const device = speech.getVoices().find(v => v.localService && v.lang.slice(0, 2) === language.slice(0, 2))
      if (!device) {
        setFailed(true)
        return
      }
      const line = new SpeechSynthesisUtterance(text)
      line.lang = language
      line.voice = device
      line.pitch = { gentle: 1, bright: 1.35, deep: 0.8 }[voice]
      line.rate = { gentle: 0.86, bright: 1.04, deep: 0.96 }[voice]
      const finish = (error: boolean) => {
        if (active.current !== line) return
        active.current = null
        setTalking(false)
        setFailed(error)
      }
      line.onend = () => { finish(false) }
      line.onerror = () => { finish(true) }
      active.current = line
      setFailed(false)
      setTalking(true)
      speech.speak(line)
    } catch (_unsupportedVoice) {
      active.current = null
      setTalking(false)
      setFailed(true)
    }
  }
  return (
    <>
      <button type="button" className={css.link} onClick={speak}>{t(talking ? 'buddy.stop' : 'buddy.read')}</button>
      {failed && <span className={css.muted} role="status">{t('buddy.unsupported')}</span>}
    </>
  )
}

type Branch = 'discover' | 'make' | 'challenge' | 'custom'
type Answer = { text: string; branch: Branch }

function BuddySession({ t, title, kind, scope, onSuggest, onAsk }: BuddyProps) {
  const storage = 'youth.workbench.buddy.' + scope
  const [profile, setProfile] = useState(() => loadBuddy(storage, t('buddy.name')))
  const [saved, setSaved] = useState(true)
  const [editing, setEditing] = useState(false)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [input, setInput] = useState('')
  const [first, second] = answers
  const topic = /打地鼠|whack/iu.test(title) ? 'mole' : kind
  const choices: Answer[] = first
    ? (['one', 'two'] as const).map(key => ({ text: t(`buddy.next.${first.branch}.${key}`), branch: first.branch }))
    : (['discover', 'make', 'challenge'] as const).map(branch => ({ text: t(`buddy.${topic}.${branch}`), branch }))
  const reply = first ? t(`buddy.next.${first.branch}`, { idea: first.text }) : t(`buddy.${topic}`)
  const prompt = first && second ? t('buddy.prompt', { title, first: first.text, second: second.text }) : ''
  const add = (answer: Answer) => {
    setAnswers([...answers, answer])
    setInput('')
  }
  const cancel = useCallback(() => { setEditing(false) }, [])
  const dictate = useCallback((text: string) => { setInput(text.slice(0, 160)) }, [])
  const save = useCallback((next: BuddyProfile) => {
    setProfile(next)
    setEditing(false)
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      setSaved(true)
    } catch (_unavailableStorage) {
      setSaved(false)
    }
  }, [storage])
  if (editing) return <BuddyDress t={t} profile={profile} save={save} cancel={cancel} />
  const question = second ? t('buddy.done') : reply
  const reading = second ? prompt : [question, ...choices.map(item => item.text)].join('  ')
  return (
    <section className={css.pane} aria-label={t('buddy.title')}>
      <div className={css.top}>
        <BuddyAvatar look={profile.look} />
        <div className={css.name}><h3 className={css.heading}>{profile.name}</h3>
          <button type="button" className={css.link} onClick={() => { setEditing(true) }}>{t('buddy.edit')}</button>
        </div>
      </div>
      {!saved && <p className={css.muted} role="status">{t('buddy.localOnly')}</p>}
      <div className={css.question} aria-live="polite">
        <p>{question}</p>
        <Reader key={reading} t={t} text={reading} voice={profile.voice} />
      </div>
      {second ? <>
        <p className={css.summary}>{prompt}</p>
        <button type="button" className={css.primary} onClick={() => { onSuggest(prompt) }}>{t('buddy.keep')}</button>
        <button type="button" className={css.plain} onClick={() => { onAsk(prompt) }}>{t('buddy.ask')}</button>
      </> : <>
        {choices.map(choice => (
          <button type="button" key={choice.text} className={css.choice} onClick={() => { add(choice) }}>{choice.text}</button>
        ))}
        <form key={reply} className={css.custom} onSubmit={(event) => {
          event.preventDefault()
          if (input.trim()) add({ text: input.trim(), branch: 'custom' })
        }}>
          <input className={css.input} value={input} placeholder={t('buddy.answer')} aria-label={t('buddy.answer')}
            maxLength={160} onChange={(event) => { setInput(event.target.value) }} />
          <VoiceInput t={t} onText={dictate} />
          <button type="submit" className={css.primary} disabled={!input.trim()}>{t('buddy.accept')}</button>
        </form>
      </>}
      {first && <div className={css.buttons}>
        <button type="button" className={css.link} onClick={() => {
          setAnswers(answers.slice(0, -1))
          setInput('')
        }}>{t('buddy.back')}</button>
        {second && <button type="button" className={css.link} onClick={() => { setAnswers([]) }}>{t('buddy.restart')}</button>}
      </div>}
      <p className={css.muted}>{t('buddy.about')}</p>
    </section>
  )
}

/**
 * Ask two short questions. Only the child's chosen handoff sends text to a draft.
 * @param props - Current work, local preference scope and the two handoffs.
 * @returns A new conversation for each project in the workspace.
 */
export function StudioBuddy(props: BuddyProps) {
  return <BuddySession key={JSON.stringify([props.scope, props.title, props.kind])} {...props} />
}
