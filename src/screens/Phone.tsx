/** /live — the participant's phone. Join with a code, then follow the host slide by slide. */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  AGREE_LABELS,
  ANSWERABLE,
  CODE_LENGTH,
  LIMITS,
  POINTS_BUDGET,
  REACTIONS,
  cleanCode,
  formatNumber,
  type Answer,
  type GridSlide,
  type MeState,
  type NumberSlide,
  type PublicState,
  type Results,
  type Slide,
} from '../lib/deck'
import { BRAND, BrandMark } from '../brand'
import { live, participantId, readJson, useNow, usePoll, writeJson, type ApiError } from '../lib/api'
import { Board, GridChart, QaList, SlideResults } from '../components/Results'
import { LETTERS } from '../lib/letters'

type Joined = { code: string; name: string }
const JOINED_KEY = 'live_kit_joined'
const answersKey = (code: string) => `live_kit_answers_${code}`
const votesKey = (code: string) => `live_kit_votes_${code}`

const MESSAGES: Record<string, string> = {
  not_found: '그 코드로 열린 모임이 없어요. 화면의 코드를 다시 확인해 주세요.',
  bad_code: `참여 코드는 영어 글자 ${CODE_LENGTH}개예요.`,
  ended: '이 모임은 끝났어요.',
  closed: '이 슬라이드는 응답이 마감됐어요.',
  not_current: '진행자가 다음으로 넘어갔어요.',
  already_answered: '응답이 이미 확정됐어요.',
  not_started: '아직이에요. 시작 신호를 기다려 주세요.',
  rate_limited: '조금 천천히, 잠시 뒤에 다시 해 주세요.',
  not_configured: '아직 모임 기능이 켜져 있지 않아요.',
  unavailable: '아직 모임 기능이 켜져 있지 않아요.',
  offline: '인터넷 연결이 끊긴 것 같아요.',
  join_first: '먼저 모임에 참여해 주세요.',
  name_flagged: '다른 이름을 적어 주세요. 이름이 큰 화면에 나올 수 있어요.',
  bad_ballot: '받으신 종이의 투표 번호 8자리를 적어 주세요.',
  ballot_wrong: '없는 투표 번호예요. 종이의 숫자 8자리를 다시 확인해 주세요.',
  ballot_used: '이미 쓴 투표 번호예요. 번호 하나로 한 번만 들어올 수 있어요. 진행자에게 말씀해 주세요.',
}
const message = (e: unknown) => MESSAGES[(e as ApiError)?.error] ?? '문제가 생겼어요. 다시 해 주세요.'

export function Phone() {
  const pid = useMemo(() => participantId(), [])
  const [joined, setJoined] = useState<Joined | null>(() => {
    const j = readJson<Joined | null>(JOINED_KEY, null)
    const fromUrl = cleanCode(new URLSearchParams(location.search).get('c'))
    return j && (!fromUrl || fromUrl === j.code) ? j : null
  })
  const leave = () => {
    writeJson(JOINED_KEY, null)
    setJoined(null)
  }
  return <div className="lv">{joined ? <Room pid={pid} joined={joined} onLeave={leave} /> : <JoinForm pid={pid} onJoined={(j) => (writeJson(JOINED_KEY, j), setJoined(j))} />}</div>
}

function JoinForm({ pid, onJoined }: { pid: string; onJoined: (j: Joined) => void }) {
  const [code, setCode] = useState(() => cleanCode(new URLSearchParams(location.search).get('c')) ?? '')
  const [name, setName] = useState(() => readJson<string>('live_kit_name', ''))
  const [ballot, setBallot] = useState(() => (new URLSearchParams(location.search).get('b') ?? '').replace(/[^0-9]/g, '').slice(0, 8))
  // 한국어판: 공식 투표 모드인지는 참여 코드가 다 들어오면 모임 정보를 보고 압니다. QR(b=)로 왔으면 처음부터 투표 모드입니다.
  const [ballotMode, setBallotMode] = useState(() => new URLSearchParams(location.search).has('b'))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const c = cleanCode(code)
    if (!c) return
    let stale = false
    live
      .state(c)
      .then((st) => !stale && setBallotMode(!!st.settings?.ballot))
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [code])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const c = cleanCode(code)
    if (!c) return setErr(MESSAGES.bad_code)
    if (ballotMode && ballot.length !== 8) return setErr(MESSAGES.bad_ballot)
    if (!ballotMode && !name.trim()) return setErr('이름을 적어 주세요. 진행자가 반갑게 맞을 수 있어요.')
    setBusy(true)
    setErr('')
    try {
      const r = await live.join(c, pid, ballotMode ? '' : name, ballotMode ? ballot : undefined)
      if (!ballotMode) writeJson('live_kit_name', r.name)
      history.replaceState(null, '', `/live?c=${c}`)
      onJoined({ code: c, name: r.name })
    } catch (x) {
      setErr(message(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="lv-phone">
      <header className="lv-phone-top">
        <span>{BRAND.name.toUpperCase()}</span>
        <span className="lv-brand">
          <BrandMark />
        </span>
      </header>
      <main className="lv-phone-main">
        <form className="lv-joinform" onSubmit={submit} noValidate>
          <div className="lv-eyebrow">모임 참여하기</div>
          <h1 className="lv-title">화면에 보이는 참여 코드를 적어 주세요.</h1>
          <label className="lv-field">
            <span>참여 코드</span>
            <input
              className="lv-input is-code"
              value={code}
              onChange={(e) =>
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z]/g, '')
                    .slice(0, CODE_LENGTH),
                )
              }
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="····"
              aria-label="참여 코드"
            />
          </label>
          {ballotMode ? (
            <label className="lv-field">
              <span>투표 번호 (종이에 적힌 숫자 8자리)</span>
              <input
                className="lv-input is-code"
                value={ballot}
                onChange={(e) => setBallot(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                inputMode="numeric"
                autoComplete="off"
                placeholder="········"
                aria-label="투표 번호"
              />
            </label>
          ) : (
            <label className="lv-field">
              <span>이름</span>
              <input className="lv-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.name} autoComplete="given-name" placeholder="이름만 적어도 돼요" />
            </label>
          )}
          {err && (
            <div className="lv-error" role="alert">
              {err}
            </div>
          )}
          <button className="lv-btn is-primary is-block" disabled={busy}>
            {busy ? '참여하는 중…' : '참여하기'}
          </button>
          <p className="lv-muted" style={{ fontSize: 13, margin: 0 }}>
            {ballotMode
              ? '무기명 투표예요. 이름은 받지 않고, 어떤 번호를 누가 썼는지도 저장하지 않아요. 번호 하나로 한 번만 들어올 수 있어요.'
              : '이름과 응답만 저장해요. 단어 구름과 자유 답변은 이름 없이 화면에 나와요.'}
          </p>
        </form>
      </main>
      <div />
    </div>
  )
}

function Room({ pid, joined, onLeave }: { pid: string; joined: Joined; onLeave: () => void }) {
  const { code } = joined
  const load = useCallback(() => live.state(code), [code])
  const { data: s, error, offset, refresh } = usePoll<PublicState>(load, 1200)
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => readJson(answersKey(code), {}))
  const [asking, setAsking] = useState(false)

  const remember = (slide: string, a: Answer) => {
    const next = { ...answers, [slide]: a }
    setAnswers(next)
    writeJson(answersKey(code), next)
  }

  // A session that no longer exists (or a code from yesterday) sends the phone back to the join form.
  useEffect(() => {
    if (error?.status === 404) onLeave()
  }, [error, onLeave])

  // Rejoin quietly on load, so a server that forgot us (dev restart) or a renamed person is current.
  useEffect(() => {
    live.join(code, pid, joined.name).catch(() => {})
  }, [code, pid, joined.name])

  return (
    <div className="lv-phone">
      <header className="lv-phone-top">
        <span>
          <b>{code}</b> · {joined.name}
        </span>
        <button className="lv-btn is-quiet is-small" onClick={onLeave}>
          나가기
        </button>
      </header>
      <main className="lv-phone-main" aria-live="polite">
        {!s ? (
          error ? (
            <div className="lv-status is-quiet">{message(error)}</div>
          ) : (
            <div className="lv-status is-quiet">연결하는 중…</div>
          )
        ) : s.phase === 'ended' ? (
          <Ended code={code} pid={pid} />
        ) : s.settings.paced && s.slides ? (
          <Paced s={s} pid={pid} answers={answers} remember={remember} />
        ) : (
          <SlideView key={s.slide.id} s={s} pid={pid} offset={offset} mine={answers[s.slide.id]} onAnswered={(a) => (remember(s.slide.id, a), refresh())} />
        )}
        {error && s && error.status !== 404 && <div className="lv-status is-quiet">{message(error)} 다시 연결하는 중…</div>}
      </main>
      {s && s.phase === 'live' && !s.settings.paced && (
        <footer className="lv-phone-bottom">
          <Reactions code={code} pid={pid} />
          {s.qaSlide && s.slide.kind !== 'qa' && !s.settings.paced && (
            <button className="lv-btn is-small" onClick={() => setAsking(true)}>
              질문하기
            </button>
          )}
        </footer>
      )}
      {asking && <AskSheet code={code} pid={pid} onClose={() => setAsking(false)} />}
    </div>
  )
}

function SlideView({ s, pid, offset, mine, onAnswered }: { s: PublicState; pid: string; offset: number; mine?: Answer; onAnswered: (a: Answer) => void }) {
  const slide = s.slide
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (a: Answer) => {
    setBusy(true)
    setErr('')
    try {
      await live.answer(s.code, pid, slide.id, a)
      onAnswered(a)
    } catch (x) {
      // A quiz answer the server already has is still this person's answer.
      if ((x as ApiError).error === 'already_answered') onAnswered(a)
      setErr(message(x))
    } finally {
      setBusy(false)
    }
  }
  const head = (
    <>
      <div className="lv-row" style={{ justifyContent: 'space-between' }}>
        <div className="lv-eyebrow">{slide.kind === 'content' ? slide.eyebrow || '화면을 보세요' : `${s.index + 1} / ${s.count}`}</div>
        {s.timerAt != null && s.timerSeconds != null && slide.kind !== 'quiz' && <Clock at={s.timerAt} seconds={s.timerSeconds} offset={offset} />}
      </div>
      <h1 className="lv-title">{slide.title}</h1>
      {slide.image && <img className="lv-phone-img" src={slide.image} alt="" />}
    </>
  )
  const errBox = err && (
    <div className="lv-error" role="alert">
      {err}
    </div>
  )

  // After answering, the phone shows the room's result too, when the host has results on.
  const room =
    mine && s.showResults && s.results ? (
      <div className="lv-phone-results">
        <div className="lv-eyebrow is-plain">모두의 응답</div>
        <SlideResults slide={slide} results={s.results} compact />
      </div>
    ) : null
  const tail = (
    <>
      {errBox}
      <Note s={s} answered={!!mine} />
      {room}
    </>
  )

  switch (slide.kind) {
    case 'content':
      return (
        <>
          {head}
          {slide.body && (
            <p className="lv-serif lv-muted" style={{ margin: 0, whiteSpace: 'pre-line', lineHeight: 1.45 }}>
              {slide.body}
            </p>
          )}
          <div className="lv-status is-quiet">화면을 함께 봐 주세요.</div>
        </>
      )
    case 'poll':
      return (
        <>
          {head}
          {slide.multi ? (
            <MultiChoices
              key={JSON.stringify(mine ?? null)}
              slide={slide}
              max={slide.multi}
              exact={!!slide.exact}
              initial={mine && 'choices' in mine ? mine.choices : []}
              disabled={!s.accepting || busy}
              onSend={(choices) => send({ choices })}
              sent={!!mine}
            />
          ) : (
            <Choices slide={slide} picked={mine && 'choice' in mine ? mine.choice : -1} disabled={!s.accepting || busy} onPick={(i) => send({ choice: i })} />
          )}
          {tail}
        </>
      )
    case 'quiz':
      return <Quiz s={s} slide={slide} pid={pid} offset={offset} mine={mine} busy={busy} send={send} errBox={errBox} />
    case 'scale': {
      const picked = mine && 'value' in mine ? mine.value : -1
      return (
        <>
          {head}
          {slide.mode === 'agree' ? (
            <div className="lv-choices" role="radiogroup" aria-label={slide.title}>
              {AGREE_LABELS.map((l, i) => (
                <button
                  key={l}
                  role="radio"
                  aria-checked={picked === i + 1}
                  className={`lv-choice is-agree${picked === i + 1 ? ' is-picked' : ''}`}
                  disabled={!s.accepting || busy}
                  onClick={() => send({ value: i + 1 })}
                >
                  <i className={`lv-key is-div-${i + 1}`} aria-hidden />
                  <span>{l}</span>
                  <span aria-hidden>{picked === i + 1 ? '✓' : ''}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="lv-scalepick" role="radiogroup" aria-label={slide.title}>
                {Array.from({ length: slide.max }, (_, i) => i + 1).map((v) => (
                  <button
                    key={v}
                    role="radio"
                    aria-checked={picked === v}
                    className={picked === v ? 'is-picked' : ''}
                    disabled={!s.accepting || busy}
                    onClick={() => send({ value: v })}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="lv-row lv-mono lv-muted" style={{ justifyContent: 'space-between', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                <span>{slide.minLabel}</span>
                <span>{slide.maxLabel}</span>
              </div>
            </>
          )}
          {tail}
        </>
      )
    }
    case 'rank':
      return (
        <>
          {head}
          <RankInput
            key={JSON.stringify(mine ?? null)}
            options={slide.options}
            initial={mine && 'order' in mine ? mine.order : null}
            disabled={!s.accepting || busy}
            onSend={(order) => send({ order })}
            sent={!!mine}
          />
          {tail}
        </>
      )
    case 'points':
      return (
        <>
          {head}
          <PointsInput
            key={JSON.stringify(mine ?? null)}
            options={slide.options}
            initial={mine && 'points' in mine ? mine.points : null}
            disabled={!s.accepting || busy}
            onSend={(points) => send({ points })}
            sent={!!mine}
          />
          {tail}
        </>
      )
    case 'number':
      return (
        <>
          {head}
          <NumberInput
            key={JSON.stringify(mine ?? null)}
            slide={slide}
            initial={mine && 'number' in mine ? mine.number : null}
            disabled={!s.accepting || busy}
            onSend={(n) => send({ number: n })}
            sent={!!mine}
          />
          {mine && 'number' in mine && !s.showResults && <div className="lv-status">내 예측: {formatNumber(mine.number, slide.unit)}. 정답은 공개할 때 알려 드려요.</div>}
          {mine && 'number' in mine && s.showResults && slide.answer != null && (
            <div className="lv-status">
              내 예측 {formatNumber(mine.number, slide.unit)}:{' '}
              {mine.number === slide.answer ? '정확히 맞혔어요.' : `정답과 ${formatNumber(Math.abs(mine.number - slide.answer), slide.unit)} 차이가 나요.`}
            </div>
          )}
          {errBox}
          {s.accepting && mine && !s.showResults ? null : <Note s={s} answered={!!mine} />}
          {room}
        </>
      )
    case 'grid':
      return (
        <>
          {head}
          <GridInput
            key={JSON.stringify(mine ?? null)}
            slide={slide}
            initial={mine && 'x' in mine ? mine : null}
            disabled={!s.accepting || busy}
            onSend={(p) => send(p)}
            sent={!!mine}
          />
          {errBox}
          <Note s={s} answered={!!mine} />
          {mine && s.showResults && s.results?.kind === 'grid' && (
            <div className="lv-phone-results">
              <div className="lv-eyebrow is-plain">모두의 응답 · 금색 점이 나예요</div>
              <GridChart slide={slide} points={s.results.points} mean={s.results.mean} mine={'x' in mine ? mine : null} />
            </div>
          )}
        </>
      )
    case 'wordcloud':
      return (
        <>
          {head}
          <Words
            key={JSON.stringify(mine ?? null)}
            entries={slide.entries}
            initial={mine && 'words' in mine ? mine.words : []}
            disabled={!s.accepting || busy}
            onSend={(words) => send({ words })}
            sent={!!mine}
          />
          {tail}
        </>
      )
    case 'open':
      return (
        <>
          {head}
          <OpenText
            key={JSON.stringify(mine ?? null)}
            initial={mine && 'text' in mine ? mine.text : ''}
            disabled={!s.accepting || busy}
            onSend={(text) => send({ text })}
            sent={!!mine}
          />
          {tail}
        </>
      )
    case 'qa':
      return (
        <>
          {head}
          <AskInline code={s.code} pid={pid} />
          <QaVotes s={s} pid={pid} />
        </>
      )
    case 'leaderboard':
      return <Leader s={s} pid={pid} />
  }
}

function Note({ s, answered }: { s: PublicState; answered: boolean }) {
  if (!s.accepting) return <div className="lv-status is-quiet">응답 마감</div>
  if (answered) return <div className="lv-status">보냈어요. 진행자가 넘어가기 전까지 바꿀 수 있어요.</div>
  return null
}

function Choices({
  slide,
  picked,
  disabled,
  onPick,
  quiz,
  correct = -1,
}: {
  slide: Slide & { options: string[] }
  picked: number
  disabled: boolean
  onPick: (i: number) => void
  quiz?: boolean
  correct?: number
}) {
  return (
    <div className={`lv-choices${quiz ? ' is-quiz' : ''}`} role="radiogroup" aria-label={slide.title}>
      {slide.options.map((o, i) => {
        const dim = (correct >= 0 && i !== correct) || (quiz && picked >= 0 && picked !== i && correct < 0)
        return (
          <button
            key={i}
            role="radio"
            aria-checked={picked === i}
            className={`lv-choice${picked === i || correct === i ? ' is-picked' : ''}${dim ? ' is-dim' : ''}`}
            disabled={disabled}
            onClick={() => onPick(i)}
          >
            <span className="lv-bar-mark" aria-hidden>
              {LETTERS[i]}
            </span>
            <span>{o}</span>
            {!quiz && <span aria-hidden>{picked === i ? '✓' : ''}</span>}
          </button>
        )
      })}
    </div>
  )
}

function Quiz({
  s,
  slide,
  pid,
  offset,
  mine,
  busy,
  send,
  errBox,
}: {
  s: PublicState
  slide: Extract<Slide, { kind: 'quiz' }>
  pid: string
  offset: number
  mine?: Answer
  busy: boolean
  send: (a: Answer) => void
  errBox: ReactNode
}) {
  const now = useNow(!s.showResults && s.timerAt != null) + offset
  const [me, setMe] = useState<MeState | null>(null)
  const [typed, setTyped] = useState('')
  useEffect(() => {
    if (!s.showResults) return
    let on = true
    live
      .me(s.code, pid)
      .then((m) => on && setMe(m))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [s.showResults, s.code, pid])
  const picked = mine && 'choice' in mine ? mine.choice : -1
  const wrote = mine && 'text' in mine ? mine.text : null
  const answered = picked >= 0 || wrote != null
  const lead = s.timerAt != null && now < s.timerAt
  const left = s.timerAt != null ? Math.max(0, (s.timerAt + slide.seconds * 1000 - now) / 1000) : 0
  const open = s.accepting && !lead && left > 0 && !answered

  if (s.showResults) {
    const right = !!me?.last?.correct
    return (
      <>
        <div className="lv-eyebrow">{!answered ? '응답 없음' : right ? '정답이에요' : '아쉬워요'}</div>
        <div className="lv-big">{right && me?.last ? `+${me.last.points}` : !answered ? '—' : '0'}</div>
        {right && me && me.streak > 1 && <div className="lv-streak">{me.streak}번 연속 정답 · 연속 정답 보너스 포함</div>}
        <h1 className="lv-title" style={{ fontSize: 22 }}>
          {slide.title}
        </h1>
        {slide.typed ? (
          <div className="lv-status">
            정답: <b>{slide.typed[0]}</b>
            {wrote != null && !right ? ` · 내가 쓴 답: “${wrote}”` : ''}
          </div>
        ) : (
          <Choices slide={slide} picked={picked} correct={slide.correct} disabled onPick={() => {}} quiz />
        )}
        {me && me.rank != null && (
          <div className="lv-status">
            {me.score.toLocaleString('ko-KR')}점 · {me.of}명 중 {me.rank}등
          </div>
        )}
      </>
    )
  }
  return (
    <>
      <div className="lv-row" style={{ justifyContent: 'space-between' }}>
        <div className="lv-eyebrow">
          퀴즈 · {s.index + 1} / {s.count}
        </div>
        <div className={`lv-mono${!lead && left <= 5 ? ' lv-gold' : ''}`} style={{ fontSize: 22 }} aria-hidden>
          {lead ? Math.ceil((s.timerAt! - now) / 1000) : Math.ceil(left)}
        </div>
      </div>
      <h1 className="lv-title">{slide.title}</h1>
      {slide.image && <img className="lv-phone-img" src={slide.image} alt="" />}
      {lead ? (
        <div className="lv-status">준비하세요…</div>
      ) : slide.typed ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (typed.trim()) send({ text: typed })
          }}
          style={{ display: 'grid', gap: 10 }}
        >
          <input
            className="lv-input is-number"
            style={{ fontSize: 24 }}
            value={wrote ?? typed}
            disabled={!open || busy}
            maxLength={LIMITS.option}
            placeholder="답을 적어 주세요"
            aria-label="내 응답"
            autoComplete="off"
            autoCorrect="off"
            onChange={(e) => setTyped(e.target.value)}
          />
          <button className="lv-btn is-primary is-block" disabled={!open || busy || !typed.trim()}>
            답 확정하기
          </button>
        </form>
      ) : (
        <Choices slide={slide} picked={picked} disabled={!open || busy} onPick={(i) => send({ choice: i })} quiz />
      )}
      {errBox}
      {answered && <div className="lv-status">답을 확정했어요. 정답을 기다려 주세요.</div>}
      {!answered && !lead && !open && <div className="lv-status is-quiet">시간이 다 됐어요.</div>}
    </>
  )
}

function Words({ entries, initial, disabled, onSend, sent }: { entries: number; initial: string[]; disabled: boolean; onSend: (w: string[]) => void; sent: boolean }) {
  const [words, setWords] = useState<string[]>(() => Array.from({ length: entries }, (_, i) => initial[i] ?? ''))
  const ok = words.some((w) => w.trim())
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) onSend(words.map((w) => w.trim()).filter(Boolean))
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      {words.map((w, i) => (
        <input
          key={i}
          className="lv-input"
          value={w}
          maxLength={LIMITS.word}
          disabled={disabled}
          placeholder={i === 0 ? '한두 단어로 적어 주세요' : '하나 더 (안 적어도 돼요)'}
          aria-label={`단어 ${i + 1}`}
          onChange={(e) => setWords(words.map((x, j) => (j === i ? e.target.value : x)))}
        />
      ))}
      <button className="lv-btn is-primary is-block" disabled={disabled || !ok}>
        {sent ? '다시 보내기' : '보내기'}
      </button>
    </form>
  )
}

function OpenText({ initial, disabled, onSend, sent }: { initial: string; disabled: boolean; onSend: (t: string) => void; sent: boolean }) {
  const [text, setText] = useState(initial)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) onSend(text)
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <textarea
        className="lv-input"
        value={text}
        maxLength={LIMITS.text}
        disabled={disabled}
        placeholder="한 줄이면 충분해요"
        aria-label="내 응답"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="lv-row" style={{ justifyContent: 'space-between' }}>
        <span className="lv-mono lv-muted" style={{ fontSize: 12 }}>
          {text.length} / {LIMITS.text}
        </span>
      </div>
      <button className="lv-btn is-primary is-block" disabled={disabled || !text.trim()}>
        {sent ? '다시 보내기' : '보내기'}
      </button>
    </form>
  )
}

function AskInline({ code, pid }: { code: string; pid: string }) {
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!text.trim()) return
        try {
          const r = await live.ask(code, pid, text)
          setText('')
          setNote(r.held ? '진행자에게 보냈어요. 진행자가 확인한 뒤 화면에 나와요.' : '질문을 보냈어요. 듣고 싶은 다른 질문에도 공감을 눌러 주세요.')
        } catch (x) {
          setNote(message(x))
        }
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <textarea
        className="lv-input"
        style={{ minHeight: 72 }}
        value={text}
        maxLength={LIMITS.question}
        placeholder="질문을 적어 주세요"
        aria-label="내 질문"
        onChange={(e) => setText(e.target.value)}
      />
      <button className="lv-btn is-primary is-block" disabled={!text.trim()}>
        질문 보내기
      </button>
      {note && <div className="lv-status">{note}</div>}
    </form>
  )
}

function QaVotes({ s, pid }: { s: PublicState; pid: string }) {
  const [votes, setVotes] = useState<Record<string, boolean>>(() => readJson(votesKey(s.code), {}))
  const questions = s.results?.kind === 'qa' ? s.results.questions : []
  const toggle = async (id: string) => {
    const on = !votes[id]
    const next = { ...votes, [id]: on }
    setVotes(next)
    writeJson(votesKey(s.code), next)
    try {
      await live.vote(s.code, pid, id, on)
    } catch {
      setVotes(votes)
    }
  }
  return (
    <div style={{ fontSize: 16 }}>
      <QaList
        questions={questions.map((q) => ({ ...q }))}
        actions={(q) =>
          q.answered ? (
            <span className="lv-mono lv-muted" style={{ fontSize: 11 }}>
              답변함
            </span>
          ) : (
            <button
              className={`lv-votebtn${votes[q.id] ? ' is-on' : ''}`}
              aria-pressed={!!votes[q.id]}
              aria-label={votes[q.id] ? '공감 취소하기' : '이 질문에 공감하기'}
              onClick={() => toggle(q.id)}
            >
              ▲
            </button>
          )
        }
      />
    </div>
  )
}

function AskSheet({ code, pid, onClose }: { code: string; pid: string; onClose: () => void }) {
  return (
    <div className="lv-sheet" role="dialog" aria-label="질문하기">
      <div className="lv-row" style={{ justifyContent: 'space-between' }}>
        <div className="lv-eyebrow">질문하기</div>
        <button className="lv-btn is-quiet is-small" onClick={onClose}>
          닫기
        </button>
      </div>
      <AskInline code={code} pid={pid} />
    </div>
  )
}

function Leader({ s, pid }: { s: PublicState; pid: string }) {
  const [me, setMe] = useState<MeState | null>(null)
  useEffect(() => {
    let on = true
    live
      .me(s.code, pid)
      .then((m) => on && setMe(m))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [s.code, s.index, pid])
  const slide = s.slide
  return (
    <>
      <div className="lv-eyebrow">{slide.title}</div>
      {me && me.rank != null ? (
        <>
          <div className="lv-big">{me.rank}등</div>
          <div className="lv-status">
            {me.score.toLocaleString('ko-KR')}점 · {me.of}명 참여 중
          </div>
        </>
      ) : (
        <div className="lv-status is-quiet">아직 퀴즈에 답하지 않았어요.</div>
      )}
      {s.results?.kind === 'board' && (
        <div style={{ fontSize: 16 }}>
          <Board board={s.results.board.slice(0, 5)} />
        </div>
      )}
    </>
  )
}

function Ended({ code, pid }: { code: string; pid: string }) {
  const [me, setMe] = useState<MeState | null>(null)
  useEffect(() => {
    live
      .me(code, pid)
      .then(setMe)
      .catch(() => {})
  }, [code, pid])
  return (
    <div className="lv-center">
      <div className="lv-eyebrow">모두 마쳤어요</div>
      <h1 className="lv-title">함께해 주셔서 감사합니다.</h1>
      {me?.rank != null && me.score > 0 && (
        <div className="lv-status">
          {me.score.toLocaleString('ko-KR')}점으로 {me.of}명 중 {me.rank}등을 했어요.
        </div>
      )}
      {BRAND.url && (
        <a className="lv-btn" href={BRAND.url}>
          {BRAND.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
        </a>
      )}
    </div>
  )
}

/** A tap flies its emoji up the phone and says it went to the screen, so a reaction never seems to vanish. */
function Reactions({ code, pid }: { code: string; pid: string }) {
  const [flying, setFlying] = useState<{ id: number; emoji: string; x: number; y: number }[]>([])
  const [note, setNote] = useState<{ id: number; text: string } | null>(null)
  const next = useRef(0)
  useEffect(() => {
    if (!note) return
    const t = window.setTimeout(() => setNote(null), 1800)
    return () => window.clearTimeout(t)
  }, [note])
  const send = (emoji: string, button: HTMLButtonElement) => {
    const box = button.getBoundingClientRect()
    const id = ++next.current
    setFlying((f) => [...f.slice(-11), { id, emoji, x: box.left + box.width / 2, y: box.top }])
    window.setTimeout(() => setFlying((f) => f.filter((x) => x.id !== id)), 1600)
    try {
      navigator.vibrate?.(8)
    } catch {
      /* no vibration here */
    }
    live.react(code, pid, emoji).then(
      () => setNote({ id, text: '화면으로 보냈어요' }),
      (e: ApiError) => setNote({ id, text: e.status === 429 ? '잠깐만요, 조금 천천히 눌러 주세요' : '보내지 못했어요. 다시 눌러 주세요.' }),
    )
  }
  return (
    <div className="lv-rxwrap">
      <div className="lv-rx" role="group" aria-label="화면으로 반응 보내기">
        {REACTIONS.map((r) => (
          <button key={r} aria-label={`반응 ${r} 보내기`} onClick={(e) => send(r, e.currentTarget)}>
            {r}
          </button>
        ))}
      </div>
      <div className="lv-rx-note" role="status">
        {note && <span key={note.id}>{note.text}</span>}
      </div>
      {flying.map((f) => (
        <span key={f.id} className="lv-rx-fly" style={{ left: f.x, top: f.y }} aria-hidden>
          {f.emoji}
        </span>
      ))}
    </div>
  )
}

function MultiChoices({
  slide,
  max,
  exact,
  initial,
  disabled,
  onSend,
  sent,
}: {
  slide: Slide & { options: string[] }
  max: number
  exact: boolean
  initial: number[]
  disabled: boolean
  onSend: (c: number[]) => void
  sent: boolean
}) {
  const [picked, setPicked] = useState<number[]>(initial)
  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < max ? [...p, i] : p))
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="lv-muted" style={{ fontSize: 16, fontWeight: exact ? 600 : 400 }}>
        {exact ? `꼭 ${max}개를 골라 주세요` : `${max}개까지 고를 수 있어요`} · {picked.length}개 고름
      </div>
      <div className="lv-choices" role="group" aria-label={slide.title}>
        {slide.options.map((o, i) => {
          const on = picked.includes(i)
          return (
            <button
              key={i}
              role="checkbox"
              aria-checked={on}
              className={`lv-choice${on ? ' is-picked' : ''}`}
              disabled={disabled || (!on && picked.length >= max)}
              onClick={() => toggle(i)}
            >
              <span className="lv-bar-mark" aria-hidden>
                {LETTERS[i]}
              </span>
              <span>{o}</span>
              <span aria-hidden>{on ? '✓' : ''}</span>
            </button>
          )
        })}
      </div>
      <button className="lv-btn is-primary is-block" disabled={disabled || !picked.length || (exact && picked.length !== max)} onClick={() => onSend(picked)}>
        {sent ? '다시 보내기' : '보내기'}
      </button>
    </div>
  )
}

function RankInput({ options, initial, disabled, onSend, sent }: { options: string[]; initial: number[] | null; disabled: boolean; onSend: (o: number[]) => void; sent: boolean }) {
  const [order, setOrder] = useState<number[]>(() => initial ?? options.map((_, i) => i))
  const move = (k: number, d: -1 | 1) => {
    const j = k + d
    if (j < 0 || j >= order.length) return
    const next = [...order]
    ;[next[k], next[j]] = [next[j], next[k]]
    setOrder(next)
  }
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="lv-mono lv-muted" style={{ fontSize: 12, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
        맨 위가 1순위예요. 화살표로 옮겨 주세요.
      </div>
      <ol className="lv-ranklist">
        {order.map((opt, k) => (
          <li key={opt}>
            <span className="lv-bar-mark">{k + 1}</span>
            <span>{options[opt]}</span>
            <span className="lv-rank-moves">
              <button className="lv-btn is-small" aria-label={`${options[opt]} 위로 올리기`} disabled={disabled || k === 0} onClick={() => move(k, -1)}>
                ↑
              </button>
              <button className="lv-btn is-small" aria-label={`${options[opt]} 아래로 내리기`} disabled={disabled || k === order.length - 1} onClick={() => move(k, 1)}>
                ↓
              </button>
            </span>
          </li>
        ))}
      </ol>
      <button className="lv-btn is-primary is-block" disabled={disabled} onClick={() => onSend(order)}>
        {sent ? '순서 다시 보내기' : '순서 보내기'}
      </button>
    </div>
  )
}

function PointsInput({
  options,
  initial,
  disabled,
  onSend,
  sent,
}: {
  options: string[]
  initial: number[] | null
  disabled: boolean
  onSend: (p: number[]) => void
  sent: boolean
}) {
  const [points, setPoints] = useState<number[]>(() => initial ?? options.map(() => 0))
  const used = points.reduce((a, b) => a + b, 0)
  const left = POINTS_BUDGET - used
  const set = (i: number, v: number) => setPoints(points.map((p, j) => (j === i ? Math.max(0, Math.min(p + left, Math.round(v))) : p)))
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="lv-points-left" aria-live="polite">
        {POINTS_BUDGET}점 중 <b>{left}</b>점 남았어요
        <span className="lv-points-meter" aria-hidden>
          <span style={{ width: `${used}%` }} />
        </span>
      </div>
      {options.map((o, i) => (
        <div key={i} className="lv-pointrow">
          <span className="lv-pointrow-label">{o}</span>
          <button className="lv-btn is-small" aria-label={`${o} 10점 빼기`} disabled={disabled || points[i] === 0} onClick={() => set(i, points[i] - 10)}>
            −
          </button>
          <input
            className="lv-input lv-pointrow-n"
            inputMode="numeric"
            aria-label={`${o} 점수`}
            value={points[i]}
            disabled={disabled}
            onChange={(e) => set(i, Number(e.target.value.replace(/\D/g, '')) || 0)}
          />
          <button className="lv-btn is-small" aria-label={`${o} 10점 더하기`} disabled={disabled || left === 0} onClick={() => set(i, points[i] + Math.min(10, left))}>
            +
          </button>
        </div>
      ))}
      <button className="lv-btn is-primary is-block" disabled={disabled || used === 0} onClick={() => onSend(points)}>
        {sent ? '다시 보내기' : '보내기'}
      </button>
    </div>
  )
}

function NumberInput({ slide, initial, disabled, onSend, sent }: { slide: NumberSlide; initial: number | null; disabled: boolean; onSend: (n: number) => void; sent: boolean }) {
  const [v, setV] = useState(initial == null ? '' : String(initial))
  const n = Number(v.replace(',', '.'))
  const ok = v.trim() !== '' && Number.isFinite(n) && n >= slide.min && n <= slide.max
  const span = slide.max - slide.min
  const step = span <= 20 ? 0.5 : span <= 200 ? 1 : 10 ** Math.floor(Math.log10(span / 100))
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) onSend(n)
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <div className="lv-numberfield">
        <input
          className="lv-input is-number"
          inputMode="decimal"
          value={v}
          disabled={disabled}
          placeholder="내 예측"
          aria-label="내 예측"
          onChange={(e) => setV(e.target.value)}
        />
        {slide.unit && <span className="lv-mono">{slide.unit}</span>}
      </div>
      <input
        type="range"
        className="lv-range"
        min={slide.min}
        max={slide.max}
        step={step}
        value={ok ? n : (slide.min + slide.max) / 2}
        disabled={disabled}
        aria-label="내 예측 (막대로 고르기)"
        onChange={(e) => setV(e.target.value)}
      />
      <div className="lv-row lv-mono lv-muted" style={{ justifyContent: 'space-between', fontSize: 12 }}>
        <span>{formatNumber(slide.min, slide.unit)}</span>
        <span>{formatNumber(slide.max, slide.unit)}</span>
      </div>
      <button className="lv-btn is-primary is-block" disabled={disabled || !ok}>
        {sent ? '예측 다시 보내기' : '예측 보내기'}
      </button>
    </form>
  )
}

function GridInput({
  slide,
  initial,
  disabled,
  onSend,
  sent,
}: {
  slide: GridSlide
  initial: { x: number; y: number } | null
  disabled: boolean
  onSend: (p: { x: number; y: number }) => void
  sent: boolean
}) {
  const [p, setP] = useState(initial ?? { x: 50, y: 50 })
  const [touched, setTouched] = useState(!!initial)
  const pick = (q: { x: number; y: number }) => {
    if (disabled) return
    setP(q)
    setTouched(true)
  }
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="lv-mono lv-muted" style={{ fontSize: 12, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
        네모 안을 누르거나 아래 막대를 움직여 주세요
      </div>
      <GridChart slide={slide} points={[]} mean={null} onPick={pick} mine={touched ? p : null} />
      <label className="lv-field">
        <span>
          {slide.xLow} → {slide.xHigh}
        </span>
        <input type="range" className="lv-range" min={0} max={100} value={p.x} disabled={disabled} onChange={(e) => pick({ ...p, x: Number(e.target.value) })} />
      </label>
      <label className="lv-field">
        <span>
          {slide.yLow} → {slide.yHigh}
        </span>
        <input type="range" className="lv-range" min={0} max={100} value={p.y} disabled={disabled} onChange={(e) => pick({ ...p, y: Number(e.target.value) })} />
      </label>
      <button className="lv-btn is-primary is-block" disabled={disabled || !touched} onClick={() => onSend(p)}>
        {sent ? '내 점 옮기기' : '내 점 찍기'}
      </button>
    </div>
  )
}

/** A slide's own clock on the phone: seconds left, then "Time's up". */
function Clock({ at, seconds, offset }: { at: number; seconds: number; offset: number }) {
  const now = useNow(true, 250) + offset
  const left = Math.ceil((at + seconds * 1000 - now) / 1000)
  return (
    <span className={`lv-mono${left <= 5 ? ' lv-gold' : ''}`} style={{ fontSize: 15 }} aria-label={left > 0 ? `${left}초 남음` : '시간이 다 됐어요'}>
      {left > 0 ? `${left}초` : '시간 끝'}
    </span>
  )
}

const pacedKey = (code: string) => `live_kit_paced_${code}`

/**
 * Self-paced: the phone holds its own place in the deck. Results for a slide come after answering it, when the host
 * has results on. Content slides are pages to read; the last "Next" finishes.
 */
function Paced({ s, pid, answers, remember }: { s: PublicState; pid: string; answers: Record<string, Answer>; remember: (slide: string, a: Answer) => void }) {
  const slides = s.slides ?? []
  const [i, setI] = useState(() => Math.min(readJson<number>(pacedKey(s.code), 0), slides.length))
  const [results, setResults] = useState<Results | null>(null)
  const go = (n: number) => {
    setI(n)
    setResults(null)
    writeJson(pacedKey(s.code), n)
    scrollTo(0, 0)
  }
  const slide = slides[i]
  const mine = slide ? answers[slide.id] : undefined
  const wantResults = !!slide && (slide.kind === 'qa' || (!!mine && s.showResults))
  useEffect(() => {
    if (!wantResults || !slide) return
    let on = true
    const load = () =>
      live.slideResults(s.code, slide.id).then(
        (r) => on && setResults(r.results),
        () => {},
      )
    load()
    const t = window.setInterval(load, 4000)
    return () => {
      on = false
      window.clearInterval(t)
    }
  }, [wantResults, slide, s.code, mine])
  if (!slide)
    return (
      <div className="lv-center">
        <div className="lv-eyebrow">모두 마쳤어요</div>
        <h1 className="lv-title">감사합니다. 모든 질문을 마쳤어요.</h1>
        <button className="lv-btn" onClick={() => go(0)}>
          처음부터 다시 보기
        </button>
      </div>
    )
  const view: PublicState = { ...s, slide, index: i, results: results ?? undefined, showResults: !!results, timerAt: null, timerSeconds: null }
  return (
    <>
      <div className="lv-paced-progress" aria-label={`전체 ${slides.length}개 중 ${i + 1}번째`}>
        <i style={{ width: `${((i + 1) / slides.length) * 100}%` }} />
      </div>
      <SlideView key={slide.id} s={view} pid={pid} offset={0} mine={mine} onAnswered={(a) => remember(slide.id, a)} />
      <nav className="lv-paced-nav">
        <button className="lv-btn" onClick={() => go(i - 1)} disabled={i === 0}>
          ← 이전
        </button>
        <span className="lv-mono lv-muted" style={{ fontSize: 12 }}>
          {i + 1} / {slides.length}
        </span>
        <button className="lv-btn is-ink" onClick={() => go(i + 1)}>
          {i === slides.length - 1 ? '마치기' : ANSWERABLE.has(slide.kind) && !mine ? '건너뛰기' : '다음 →'}
        </button>
      </nav>
    </>
  )
}
