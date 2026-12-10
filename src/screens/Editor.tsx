/** The deck editor: the slide list, the slide's form (or the deck's settings), and a live preview at stage size. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  AGREE_LABELS,
  ANSWERABLE,
  KIND_HINT,
  KIND_LABEL,
  POINTS_BUDGET,
  comparable,
  LIMITS,
  blankSlide,
  cleanDeck,
  uid,
  type Deck,
  type DeckSettings,
  type PollChart,
  type Results,
  type Slide,
  type SlideKind,
} from '../lib/deck'
import { joinHost, joinUrl, live, writeJson, type ApiError } from '../lib/api'
import { ADMIN, adminKey, download, slug, type Hosting, type Saved } from '../lib/hostStore'
import { LETTERS } from '../lib/letters'
import { Stage } from '../components/Stage'

const ADDABLE: SlideKind[] = ['poll', 'wordcloud', 'open', 'scale', 'rank', 'points', 'number', 'grid', 'quiz', 'qa', 'content', 'leaderboard']

export function Editor({
  saved,
  onSave,
  onBack,
  onLive,
  themeBtn,
  shared,
}: {
  saved: Saved
  onSave: (d: Deck) => void
  onBack: () => void
  onLive: (h: Hosting) => void
  themeBtn: ReactNode
  /** The deck is in the shared library (saved on the server), not only this browser. */
  shared: boolean
}) {
  const [deck, setDeck] = useState<Deck>(saved.deck)
  // -1 is the deck's settings; 0… are slides.
  const [sel, setSel] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [key, setKey] = useState(adminKey)
  const [needKey, setNeedKey] = useState(false)

  // Save as you type, a beat after the last change.
  useEffect(() => {
    const t = setTimeout(() => onSave(deck), 300)
    return () => clearTimeout(t)
  }, [deck]) // eslint-disable-line react-hooks/exhaustive-deps

  const slide = deck.slides[Math.min(Math.max(0, sel), deck.slides.length - 1)]
  const setSlide = (s: Slide) => setDeck({ ...deck, slides: deck.slides.map((x) => (x.id === s.id ? s : x)) })
  const move = (d: -1 | 1) => {
    const j = sel + d
    if (j < 0 || j >= deck.slides.length) return
    const slides = [...deck.slides]
    ;[slides[sel], slides[j]] = [slides[j], slides[sel]]
    setDeck({ ...deck, slides })
    setSel(j)
  }
  const remove = () => {
    if (deck.slides.length === 1) return
    setDeck({ ...deck, slides: deck.slides.filter((_, i) => i !== sel) })
    setSel(Math.max(0, sel - 1))
  }
  const duplicate = () => {
    const slides = [...deck.slides]
    slides.splice(sel + 1, 0, { ...structuredClone(slide), id: uid() })
    setDeck({ ...deck, slides })
    setSel(sel + 1)
  }
  const add = (k: SlideKind) => {
    const slides = [...deck.slides]
    slides.splice(sel + 1, 0, blankSlide(k))
    setDeck({ ...deck, slides })
    setSel(sel + 1)
  }

  const goLive = async () => {
    const clean = cleanDeck(deck)
    if (!clean) return setErr('모든 투표와 퀴즈에는 질문과 두 개 이상의 선택지가 있어야 해요.')
    if (clean.slides.length !== deck.slides.length) return setErr('질문이나 선택지가 빠진 슬라이드가 있어요. 목록에서 하나씩 확인해 주세요.')
    if (clean.settings?.paced && clean.slides.some((x) => x.kind === 'quiz' || x.kind === 'leaderboard'))
      return setErr('각자 진행하는 슬라이드 모음에는 퀴즈나 순위표를 넣을 수 없어요. 진행자의 시간에 맞춰야 하기 때문이에요. 퀴즈와 순위표를 빼거나, 설정에서 [각자 진행]을 꺼 주세요.')
    setBusy(true)
    setErr('')
    try {
      const r = await live.create(clean, key)
      if (key) writeJson(ADMIN, key)
      onLive({ code: r.code, token: r.hostToken, title: clean.title, at: Date.now() })
    } catch (x) {
      const e = x as ApiError
      if (e.status === 403) {
        setNeedKey(true)
        setErr('모임을 시작하려면 관리자 키(LIVE_ADMIN_KEY)가 필요해요.')
      } else if (e.status === 503) setErr('모임 기능이 아직 켜져 있지 않아요. Supabase에서 supabase/migrations/0001_live.sql 파일을 실행하고, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 값을 설정해 주세요.')
      else setErr('모임을 시작하지 못했어요. 다시 해 보세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="lv lv-host">
      <header className="lv-hostbar">
        <div className="lv-row" style={{ flex: '1 1 320px' }}>
          <button className="lv-btn is-quiet is-small" onClick={onBack} aria-label="보관함으로 돌아가기">
            ←
          </button>
          <input
            className="lv-input"
            style={{ maxWidth: 420, fontFamily: 'var(--sds-font-display)', fontSize: 20, background: 'transparent', borderColor: 'transparent' }}
            value={deck.title}
            maxLength={LIMITS.title}
            aria-label="슬라이드 모음 제목"
            onChange={(e) => setDeck({ ...deck, title: e.target.value })}
          />
        </div>
        <div className="lv-hostbar-actions">
          {needKey && (
            <input
              className="lv-input"
              style={{ width: 200, minHeight: 34, fontSize: 14, padding: '6px 10px' }}
              type="password"
              placeholder="관리자 키"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label="관리자 키"
            />
          )}
          <button className="lv-btn is-small" onClick={() => download(`${slug(deck.title)}.live.json`, JSON.stringify({ deck }, null, 2), 'application/json')}>
            JSON 내보내기
          </button>
          <span className="lv-mono lv-muted" style={{ fontSize: 11 }} title={shared ? '서버의 공유 보관함에 저장됐어요' : '이 브라우저에만 저장됐어요'}>
            {shared ? '저장됨 · 공유 보관함' : '저장됨 · 이 브라우저'}
          </span>
          {themeBtn}
          <button className="lv-btn is-primary is-small" onClick={goLive} disabled={busy}>
            {busy ? '시작하는 중…' : '시작하기'}
          </button>
        </div>
        {err && (
          <div className="lv-error" role="alert" style={{ flexBasis: '100%' }}>
            {err}
          </div>
        )}
      </header>
      <div className="lv-editor">
        <nav className="lv-rail" aria-label="슬라이드 목록">
          <button className={`lv-railitem is-settings${sel === -1 ? ' is-on' : ''}`} onClick={() => setSel(-1)} aria-current={sel === -1}>
            <span className="lv-mono">⚙</span>
            <span>
              <small>모임</small>
              설정
              {deck.settings && (
                <span className="lv-chips">
                  {deck.settings.paced && <span>각자 진행</span>}
                  {deck.settings.hold && <span>거르기</span>}
                  {!!deck.settings.ballot && <span>공식 투표</span>}
                </span>
              )}
            </span>
          </button>
          {deck.slides.map((s, i) => (
            <button key={s.id} className={`lv-railitem${i === sel ? ' is-on' : ''}`} onClick={() => setSel(i)} aria-current={i === sel}>
              <span className="lv-mono">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <small>
                  {KIND_LABEL[s.kind]}
                  {s.kind === 'quiz' && s.typed ? ' · 직접 입력' : ''}
                  {s.timer ? ` · ${s.timer}초` : ''}
                  {s.notes ? ' · 메모' : ''}
                </small>
                {s.title || <em className="lv-muted">제목 없음</em>}
              </span>
            </button>
          ))}
          <div className="lv-addgrid">
            {ADDABLE.map((k) => (
              <button key={k} className="lv-btn is-small" title={KIND_HINT[k]} onClick={() => add(k)}>
                + {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </nav>
        <section className="lv-form" aria-label={sel === -1 ? '모임 설정' : '슬라이드 편집'}>
          {sel === -1 ? (
            <SettingsForm settings={deck.settings ?? {}} shared={shared} onChange={(settings) => setDeck({ ...deck, settings })} />
          ) : (
            <>
              <div className="lv-row" style={{ justifyContent: 'space-between' }}>
                <div className="lv-eyebrow">
                  {KIND_LABEL[slide.kind]} · {sel + 1} / {deck.slides.length}
                </div>
                <div className="lv-row">
                  <button className="lv-btn is-small is-quiet" onClick={() => move(-1)} disabled={sel === 0} aria-label="위로 옮기기">
                    ↑
                  </button>
                  <button className="lv-btn is-small is-quiet" onClick={() => move(1)} disabled={sel === deck.slides.length - 1} aria-label="아래로 옮기기">
                    ↓
                  </button>
                  <button className="lv-btn is-small is-quiet" onClick={duplicate}>
                    복제
                  </button>
                  <button className="lv-btn is-small is-quiet" onClick={remove} disabled={deck.slides.length === 1}>
                    삭제
                  </button>
                </div>
              </div>
              <SlideForm key={slide.id} deck={deck} slide={slide} onChange={setSlide} />
              <CommonFields key={`c-${slide.id}`} slide={slide} onChange={setSlide} />
            </>
          )}
        </section>
        <Preview deck={deck} slide={slide} index={sel} />
      </div>
    </div>
  )
}

function OptionsField({
  options,
  lo,
  hi,
  onChange,
  correct,
  onCorrect,
}: {
  options: string[]
  lo: number
  hi: number
  onChange: (o: string[], removed?: number) => void
  correct?: number
  onCorrect?: (i: number) => void
}) {
  return (
    <div className="lv-field">
      <span>선택지{onCorrect ? ' · 정답을 눌러 표시하세요' : ''}</span>
      {options.map((o, i) => (
        <div key={i} className="lv-optrow">
          {onCorrect ? (
            <button
              className={`lv-check${correct === i ? ' is-on' : ''}`}
              aria-pressed={correct === i}
              aria-label={`정답으로 표시: 선택지 ${LETTERS[i]}`}
              onClick={() => onCorrect(i)}
            >
              {LETTERS[i]}
            </button>
          ) : (
            <span className="lv-check" style={{ display: 'grid', placeItems: 'center' }} aria-hidden>
              {LETTERS[i]}
            </span>
          )}
          <input
            className="lv-input"
            value={o}
            maxLength={LIMITS.option}
            aria-label={`선택지 ${LETTERS[i]}`}
            onChange={(e) => onChange(options.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <button
            className="lv-btn is-small is-quiet"
            disabled={options.length <= lo}
            aria-label={`선택지 ${LETTERS[i]} 지우기`}
            onClick={() =>
              onChange(
                options.filter((_, j) => j !== i),
                i,
              )
            }
          >
            ×
          </button>
        </div>
      ))}
      {options.length < hi && (
        <button className="lv-btn is-small" style={{ justifySelf: 'start' }} onClick={() => onChange([...options, `선택지 ${LETTERS[options.length]}`])}>
          + 선택지
        </button>
      )}
    </div>
  )
}

function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="lv-field">
      <span>{label}</span>
      <div className="lv-segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={String(v)} role="radio" aria-checked={v === value} className={`lv-btn is-small${v === value ? ' is-on' : ''}`} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}

function CompareField({ deck, slide, onChange }: { deck: Deck; slide: Slide & { compare?: string }; onChange: (id: string | undefined) => void }) {
  const earlier = comparable(deck, slide)
  return (
    <label className="lv-field">
      <span>전후 비교</span>
      <select className="lv-input" value={slide.compare ?? ''} onChange={(e) => onChange(e.target.value || undefined)} disabled={!earlier.length}>
        <option value="">{earlier.length ? '비교 안 함' : '비교하려면 앞쪽 슬라이드에서 같은 질문을 먼저 하세요'}</option>
        {earlier.map((x) => (
          <option key={x.id} value={x.id}>
            {deck.slides.indexOf(x) + 1}번 슬라이드와 비교: {x.title.slice(0, 60)}
          </option>
        ))}
      </select>
    </label>
  )
}

const numberOr = (v: string, d: number) => {
  const n = Number(v.replace(',', '.'))
  return v.trim() !== '' && Number.isFinite(n) ? n : d
}

function SlideForm({ deck, slide, onChange }: { deck: Deck; slide: Slide; onChange: (s: Slide) => void }) {
  const title = (
    <label className="lv-field">
      <span>{slide.kind === 'content' ? '제목' : slide.kind === 'scale' && slide.mode === 'agree' ? '문장' : '질문'}</span>
      <textarea className="lv-input" style={{ minHeight: 70 }} value={slide.title} maxLength={LIMITS.title} onChange={(e) => onChange({ ...slide, title: e.target.value })} />
    </label>
  )
  const text = (label: string, value: string, set: (v: string) => void, max: number = LIMITS.label) => (
    <label className="lv-field">
      <span>{label}</span>
      <input className="lv-input" value={value} maxLength={max} onChange={(e) => set(e.target.value)} />
    </label>
  )
  switch (slide.kind) {
    case 'content':
      return (
        <>
          {text('머리글 (선택)', slide.eyebrow ?? '', (v) => onChange({ ...slide, eyebrow: v }), 60)}
          {title}
          <label className="lv-field">
            <span>본문 (선택)</span>
            <textarea className="lv-input" value={slide.body ?? ''} maxLength={LIMITS.body} onChange={(e) => onChange({ ...slide, body: e.target.value })} />
          </label>
          <p className="lv-muted" style={{ margin: 0, fontSize: 13 }}>
            이 슬라이드를 맨 앞에 두면 참여 코드와 QR 코드, 들어오는 사람들의 이름이 함께 보여요.
          </p>
        </>
      )
    case 'poll': {
      const multi = slide.multi ?? 1
      return (
        <>
          {title}
          <OptionsField
            options={slide.options}
            lo={LIMITS.options[0]}
            hi={LIMITS.options[1]}
            onChange={(options) => onChange({ ...slide, options, ...(slide.multi ? { multi: Math.min(slide.multi, options.length) } : {}) })}
          />
          <Segmented
            label="고를 수 있는 개수"
            value={multi > 1 ? 'many' : 'one'}
            options={[
              ['one', '하나'],
              ['many', '여러 개'],
            ]}
            onChange={(v) => {
              const { multi: _m, ...rest } = slide // eslint-disable-line @typescript-eslint/no-unused-vars
              onChange(v === 'many' ? { ...rest, multi: slide.options.length, chart: slide.chart === 'donut' ? undefined : slide.chart } : rest)
            }}
          />
          {multi > 1 && (
            <label className="lv-field">
              <span>최대</span>
              <select className="lv-input" value={multi} onChange={(e) => onChange({ ...slide, multi: Number(e.target.value) })}>
                {slide.options.slice(1).map((_, i) => (
                  <option key={i} value={i + 2}>
                    {slide.exact ? `정확히 ${i + 2}개` : `${i + 2}개까지`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {multi > 1 && (
            <Segmented
              label="고르는 방법"
              value={slide.exact ? 'exact' : 'upto'}
              options={[
                ['upto', '그 수까지 (적게 골라도 돼요)'],
                ['exact', '꼭 그 수만큼 (선거)'],
              ]}
              onChange={(v) => {
                const { exact: _e, ...rest } = slide // eslint-disable-line @typescript-eslint/no-unused-vars
                onChange(v === 'exact' ? { ...rest, exact: true } : rest)
              }}
            />
          )}
          <Segmented
            label="그래프"
            value={slide.chart ?? 'bars'}
            options={
              multi > 1
                ? [
                    ['bars', '가로 막대'],
                    ['columns', '세로 막대'],
                  ]
                : [
                    ['bars', '가로 막대'],
                    ['columns', '세로 막대'],
                    ['donut', '도넛'],
                  ]
            }
            onChange={(v) => onChange({ ...slide, chart: v === 'bars' ? undefined : (v as PollChart) })}
          />
          <CompareField deck={deck} slide={slide} onChange={(compare) => onChange({ ...slide, compare })} />
          {slide.compare && slide.chart && (
            <p className="lv-muted" style={{ margin: 0, fontSize: 13 }}>
              비교할 때는 늘 가로 막대로 보여 주고, 막대마다 이전 값 자리에 눈금을 남겨요.
            </p>
          )}
        </>
      )
    }
    case 'quiz':
      return (
        <>
          {title}
          <Segmented
            label="응답 방식"
            value={slide.typed ? 'type' : 'pick'}
            options={[
              ['pick', '선택지 고르기'],
              ['type', '직접 입력하기'],
            ]}
            onChange={(v) => {
              const { typed: _t, ...rest } = slide // eslint-disable-line @typescript-eslint/no-unused-vars
              onChange(
                v === 'type'
                  ? { ...rest, options: [], correct: -1, typed: [slide.options[Math.max(0, slide.correct)] || '정답'] }
                  : { ...rest, options: ['선택지 A', '선택지 B'], correct: 0 },
              )
            }}
          />
          {slide.typed ? (
            <div className="lv-field">
              <span>정답으로 인정할 답 · 대소문자 차이와 한 글자 오타는 봐줘요</span>
              {slide.typed.map((t, i) => (
                <div key={i} className="lv-optrow">
                  <span className="lv-check is-on" style={{ display: 'grid', placeItems: 'center' }} aria-hidden>
                    ✓
                  </span>
                  <input
                    className="lv-input"
                    value={t}
                    maxLength={LIMITS.option}
                    aria-label={`인정할 답 ${i + 1}`}
                    onChange={(e) => onChange({ ...slide, typed: slide.typed!.map((x, j) => (j === i ? e.target.value : x)) })}
                  />
                  <button
                    className="lv-btn is-small is-quiet"
                    disabled={slide.typed!.length <= 1}
                    aria-label={`인정할 답 ${i + 1} 지우기`}
                    onClick={() => onChange({ ...slide, typed: slide.typed!.filter((_, j) => j !== i) })}
                  >
                    ×
                  </button>
                </div>
              ))}
              {slide.typed.length < 8 && (
                <button className="lv-btn is-small" style={{ justifySelf: 'start' }} onClick={() => onChange({ ...slide, typed: [...slide.typed!, ''] })}>
                  + 다른 표기 추가
                </button>
              )}
            </div>
          ) : (
            <OptionsField
              options={slide.options}
              lo={LIMITS.quizOptions[0]}
              hi={LIMITS.quizOptions[1]}
              correct={slide.correct}
              onCorrect={(i) => onChange({ ...slide, correct: i })}
              onChange={(options, removed) => {
                const c = removed == null ? slide.correct : slide.correct === removed ? 0 : slide.correct > removed ? slide.correct - 1 : slide.correct
                onChange({ ...slide, options, correct: Math.min(c, options.length - 1) })
              }}
            />
          )}
          <label className="lv-field">
            <span>응답 시간</span>
            <select className="lv-input" value={slide.seconds} onChange={(e) => onChange({ ...slide, seconds: Number(e.target.value) })}>
              {[10, 15, 20, 30, 45, 60, 90].map((n) => (
                <option key={n} value={n}>
                  {n}초
                </option>
              ))}
            </select>
          </label>
        </>
      )
    case 'rank':
    case 'points':
      return (
        <>
          {title}
          <OptionsField options={slide.options} lo={LIMITS.listOptions[0]} hi={LIMITS.listOptions[1]} onChange={(options) => onChange({ ...slide, options })} />
          <p className="lv-muted" style={{ margin: 0, fontSize: 13 }}>
            {slide.kind === 'rank'
              ? '모두가 이 항목들의 순서를 정해요. 화면에는 전체 순위가 보이고, 1위로 고른 항목에 가장 높은 점수가 매겨져요.'
              : `모두가 최대 ${POINTS_BUDGET}점을 이 항목들에 나눠 줘요. 화면에는 항목별 합계가 보여요.`}
          </p>
        </>
      )
    case 'wordcloud':
      return (
        <>
          {title}
          <Segmented
            label="한 사람이 보낼 수 있는 단어 수"
            value={slide.entries}
            options={[
              [1, '1'],
              [2, '2'],
              [3, '3'],
            ]}
            onChange={(entries) => onChange({ ...slide, entries })}
          />
        </>
      )
    case 'scale': {
      const agree = slide.mode === 'agree'
      return (
        <>
          <Segmented
            label="종류"
            value={agree ? 'agree' : 'rating'}
            options={[
              ['rating', '점수'],
              ['agree', '동의 / 반대'],
            ]}
            onChange={(v) =>
              onChange(
                v === 'agree'
                  ? { ...slide, mode: 'agree', max: 5, minLabel: AGREE_LABELS[0], maxLabel: AGREE_LABELS[4], compare: undefined }
                  : { ...slide, mode: undefined, minLabel: '전혀 아니에요', maxLabel: '매우 그래요', compare: undefined },
              )
            }
          />
          {title}
          {!agree && (
            <>
              <Segmented
                label="범위"
                value={slide.max}
                options={[
                  [5, '1~5점'],
                  [10, '1~10점'],
                ]}
                onChange={(max) => onChange({ ...slide, max: max === 10 ? 10 : 5, compare: undefined })}
              />
              <div className="lv-split">
                {text('낮은 쪽 이름', slide.minLabel, (v) => onChange({ ...slide, minLabel: v }))}
                {text('높은 쪽 이름', slide.maxLabel, (v) => onChange({ ...slide, maxLabel: v }))}
              </div>
            </>
          )}
          {agree && (
            <p className="lv-muted" style={{ margin: 0, fontSize: 13 }}>
              매우 반대부터 매우 동의까지 다섯 단계예요. 보통을 가운데에 둔 막대 하나로 보여 줘요.
            </p>
          )}
          <CompareField deck={deck} slide={slide} onChange={(compare) => onChange({ ...slide, compare })} />
        </>
      )
    }
    case 'number':
      return (
        <>
          {title}
          <div className="lv-split">
            <label className="lv-field">
              <span>가장 낮은 예측값</span>
              <input className="lv-input" inputMode="decimal" defaultValue={slide.min} onBlur={(e) => onChange({ ...slide, min: numberOr(e.target.value, slide.min) })} />
            </label>
            <label className="lv-field">
              <span>가장 높은 예측값</span>
              <input className="lv-input" inputMode="decimal" defaultValue={slide.max} onBlur={(e) => onChange({ ...slide, max: numberOr(e.target.value, slide.max) })} />
            </label>
          </div>
          <div className="lv-split">
            {text('단위 (선택)', slide.unit ?? '', (v) => onChange({ ...slide, unit: v || undefined }), 12)}
            <label className="lv-field">
              <span>정답 (선택)</span>
              <input
                className="lv-input"
                inputMode="decimal"
                defaultValue={slide.answer ?? ''}
                placeholder="공개할 때 보여요"
                onBlur={(e) => {
                  const { answer: _a, ...rest } = slide // eslint-disable-line @typescript-eslint/no-unused-vars
                  onChange(e.target.value.trim() === '' ? rest : { ...slide, answer: numberOr(e.target.value, slide.answer ?? 0) })
                }}
              />
            </label>
          </div>
          <p className="lv-muted" style={{ margin: 0, fontSize: 13 }}>
            예측은 공개하기 전까지 숨겨 둬요. 그래서 다른 사람의 답에 휩쓸리지 않아요. 공개하면 예측이 퍼진 모양, 중앙값, 정답, 그리고 모두가 얼마나 놀랐는지(비트 단위)가 보여요.
          </p>
        </>
      )
    case 'grid':
      return (
        <>
          {title}
          <div className="lv-split">
            {text('왼쪽 (x 낮음)', slide.xLow, (v) => onChange({ ...slide, xLow: v }))}
            {text('오른쪽 (x 높음)', slide.xHigh, (v) => onChange({ ...slide, xHigh: v }))}
          </div>
          <div className="lv-split">
            {text('아래 (y 낮음)', slide.yLow, (v) => onChange({ ...slide, yLow: v }))}
            {text('위 (y 높음)', slide.yHigh, (v) => onChange({ ...slide, yHigh: v }))}
          </div>
          <div className="lv-field">
            <span>네 칸 이름 (선택)</span>
            <div className="lv-split">
              {(['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래'] as const).map((l, i) => (
                <input
                  key={l}
                  className="lv-input"
                  placeholder={l}
                  aria-label={`${l} 칸 이름`}
                  value={slide.quadrants?.[i] ?? ''}
                  maxLength={LIMITS.label}
                  onChange={(e) => {
                    const q = [...(slide.quadrants ?? ['', '', '', ''])] as [string, string, string, string]
                    q[i] = e.target.value
                    onChange({ ...slide, quadrants: q })
                  }}
                />
              ))}
            </div>
          </div>
        </>
      )
    case 'open':
      return title
    case 'qa':
      return (
        <>
          {title}
          <p className="lv-muted" style={{ margin: 0, fontSize: 13 }}>
            사람들은 모임 중 언제든 휴대폰으로 질문할 수 있어요. 이 슬라이드에는 공감을 많이 받은 질문부터 보여요.
          </p>
        </>
      )
    case 'leaderboard':
      return (
        <>
          {title}
          <label className="lv-row" style={{ gap: 10 }}>
            <input type="checkbox" checked={!!slide.final} onChange={(e) => onChange({ ...slide, final: e.target.checked || undefined })} />
            <span>시상대로 보여 주기 (마지막 순위표)</span>
          </label>
        </>
      )
  }
}

/** A seeded pseudo-random stream, so the preview's sample answers hold still between renders. */
function seeded(seed: number) {
  let t = seed
  return () => {
    t = (t + 0x6d2b79f5) | 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** Made-up answers, so the preview shows what the room will see. */
function sampleResults(slide: Slide): Results | undefined {
  const rand = seeded(slide.title.length * 31 + 7)
  if (slide.kind === 'quiz' && slide.typed)
    return {
      kind: 'typed',
      correct: 17,
      total: 24,
      answers: [
        { text: slide.typed[0] || '예루살렘', count: 15, ok: true },
        { text: '베들레헴', count: 4, ok: false },
        { text: `${(slide.typed[0] || '예루살렘').slice(0, -1)}`, count: 2, ok: true },
        { text: '나사렛', count: 3, ok: false },
      ],
    }
  switch (slide.kind) {
    case 'quiz':
    case 'poll': {
      const counts = slide.options.map((_, i) => [7, 12, 4, 9, 3, 5][i] ?? 2)
      const total = slide.kind === 'poll' && slide.multi ? 16 : counts.reduce((a, b) => a + b, 0)
      return {
        kind: 'choice',
        counts,
        total,
        ...(slide.kind === 'poll' && slide.compare ? { previous: { kind: 'choice' as const, counts: counts.map((c, i) => Math.max(0, c + [3, -4, 2, -1, 1, 0][i])), total } } : {}),
      }
    }
    case 'scale': {
      if (slide.mode === 'agree') {
        const counts = [3, 6, 4, 9, 5]
        return {
          kind: 'scale',
          counts,
          total: 27,
          average: 3.2,
          ...(slide.compare ? { previous: { kind: 'scale' as const, counts: [6, 8, 5, 6, 2], total: 27, average: 2.6 } } : {}),
        }
      }
      const counts = slide.max === 5 ? [1, 3, 8, 6, 2] : [0, 1, 1, 2, 4, 5, 6, 3, 2, 1]
      return {
        kind: 'scale',
        counts,
        total: counts.reduce((a, b) => a + b, 0),
        average: slide.max === 5 ? 3.3 : 5.9,
        ...(slide.compare ? { previous: { kind: 'scale' as const, counts, total: 20, average: slide.max === 5 ? 2.8 : 5.1 } } : {}),
      }
    }
    case 'rank': {
      const n = slide.options.length
      const scores = slide.options.map((_, i) => Math.round((n - i) * 9 + rand() * 10))
      return { kind: 'rank', scores, avg: scores.map((sc) => Math.round((n - sc / 12) * 10) / 10), firsts: slide.options.map((_, i) => Math.max(0, 6 - i * 2)), total: 18 }
    }
    case 'points':
      return { kind: 'points', totals: slide.options.map((_, i) => [520, 340, 610, 180, 250, 90, 60, 40][i] ?? 30), total: 20 }
    case 'number': {
      const span = slide.max - slide.min
      const centre = slide.answer != null ? slide.answer + span * 0.12 : slide.min + span * 0.4
      const values = Array.from({ length: 28 }, () => {
        const g = (rand() + rand() + rand() - 1.5) * span * 0.35
        return Math.min(slide.max, Math.max(slide.min, Math.round((centre + g) * 10) / 10))
      }).sort((a, b) => a - b)
      return { kind: 'number', values, total: values.length, median: (values[13] + values[14]) / 2, mean: null }
    }
    case 'grid': {
      const points = Array.from({ length: 26 }, () => ({ x: Math.round(20 + rand() * 75), y: Math.round(10 + rand() * 80) }))
      return {
        kind: 'grid',
        points,
        total: points.length,
        mean: { x: points.reduce((a, p) => a + p.x, 0) / points.length, y: points.reduce((a, p) => a + p.y, 0) / points.length },
      }
    }
    case 'wordcloud':
      return {
        kind: 'words',
        total: 18,
        words: [
          { text: '감사', count: 9 },
          { text: '은혜', count: 6 },
          { text: '기도', count: 4 },
          { text: '평안', count: 4 },
          { text: '사랑', count: 3 },
          { text: '찬양', count: 2 },
          { text: '말씀', count: 2 },
          { text: '소망', count: 1 },
          { text: '가족', count: 1 },
          { text: '쉼', count: 1 },
          { text: '회복', count: 1 },
        ],
      }
    case 'open':
      return {
        kind: 'open',
        total: 3,
        entries: [
          { id: 'a', text: '다른 분들은 한 주를 어떻게 보내는지 듣고 싶어요.', at: 3 },
          { id: 'b', text: '이번 달에는 매일 말씀을 한 장씩 읽고 싶어요.', at: 2 },
          { id: 'c', text: '솔직히 함께 밥 먹는 시간이 제일 좋아요.', at: 1 },
        ],
      }
    case 'qa':
      return {
        kind: 'qa',
        total: 2,
        questions: [
          { id: 'a', text: '새벽기도는 몇 시에 시작하나요?', votes: 7, answered: false, at: 1 },
          { id: 'b', text: '다음 소그룹 모임은 어디서 하나요?', votes: 3, answered: false, at: 2 },
        ],
      }
    case 'leaderboard':
      return {
        kind: 'board',
        total: 5,
        board: [
          { name: '하은', score: 2740 },
          { name: '민준', score: 2310 },
          { name: '서연', score: 1980 },
          { name: '도윤', score: 1200 },
          { name: '지우', score: 640 },
        ],
      }
    default:
      return undefined
  }
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="lv-toggle">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <b>{label}</b>
        <small>{hint}</small>
      </span>
    </label>
  )
}

function SettingsForm({ settings, shared, onChange }: { settings: DeckSettings; shared: boolean; onChange: (s: DeckSettings) => void }) {
  const set = (k: 'paced' | 'hold', v: boolean) => {
    const next = { ...settings }
    if (v) next[k] = true
    else delete next[k]
    onChange(next)
  }
  return (
    <>
      <div className="lv-eyebrow">모임 설정</div>
      <Toggle
        label="각자 진행"
        hint="휴대폰마다 각자 슬라이드를 넘기며 답해요. 모임 전 설문이나 모임 후 소감 받기에 좋아요. 퀴즈와 순위표는 쓸 수 없어요. 화면에는 슬라이드마다 결과와 사람들이 어디까지 했는지가 보여요."
        on={!!settings.paced}
        onChange={(v) => set('paced', v)}
      />
      <Toggle
        label="단어 거르기"
        hint="자유 답변, 단어 구름 단어, 질문 가운데 욕설·비하 표현 필터에 걸린 것은 진행자가 진행 화면에서 허락할 때까지 기다려요. 거친 말이 공유 화면에 갑자기 뜨지 않아요."
        on={!!settings.hold}
        onChange={(v) => set('hold', v)}
      />
      <Toggle
        label="공식 투표 모드 (무기명)"
        hint="임원 선거처럼 정해진 사람만 한 번씩 투표해요. 시작하면 1회용 8자리 투표 번호가 만들어지고, 진행 화면의 [투표 번호 인쇄]로 뽑아 한 장씩 나눠 드려요. 이름은 받지 않고, 어떤 번호를 누가 썼는지도 저장하지 않아요."
        on={!!settings.ballot}
        onChange={(v) => {
          const next = { ...settings }
          if (v) next.ballot = settings.ballot ?? 30
          else delete next.ballot
          onChange(next)
        }}
      />
      {!!settings.ballot && (
        <label className="lv-field">
          <span>투표 번호 개수 · 투표권이 있는 분 수보다 몇 장 넉넉하게 (최대 {LIMITS.ballots[1]}장)</span>
          <input
            className="lv-input"
            type="number"
            inputMode="numeric"
            min={LIMITS.ballots[0]}
            max={LIMITS.ballots[1]}
            value={settings.ballot}
            onChange={(e) => {
              const n = Math.round(Number(e.target.value))
              if (n >= LIMITS.ballots[0]) onChange({ ...settings, ballot: Math.min(LIMITS.ballots[1], n) })
            }}
          />
        </label>
      )}
      <p className="lv-muted" style={{ margin: 0, fontSize: 13 }}>
        {shared
          ? '이 슬라이드 모음은 공유 보관함에 있어요. 관리자 키가 있는 사람은 모두 볼 수 있어요.'
          : '이 슬라이드 모음은 이 브라우저에만 저장돼 있어요. 함께 쓰려면 보관함 화면에서 관리자 키를 넣어 주세요.'}
      </p>
    </>
  )
}

const TIMERS = [0, 15, 30, 45, 60, 90, 120]

/** Fields every slide has: the image, a timer (answerable slides), and the host's notes. */
function CommonFields({ slide, onChange }: { slide: Slide; onChange: (s: Slide) => void }) {
  const canImage = slide.kind === 'content' || slide.kind === 'poll' || slide.kind === 'quiz' || slide.kind === 'number'
  const canTimer = ANSWERABLE.has(slide.kind) && slide.kind !== 'quiz'
  const drop = (k: 'image' | 'timer' | 'notes') => {
    const next = { ...slide }
    delete next[k]
    return next
  }
  return (
    <div className="lv-common">
      {canTimer && (
        <label className="lv-field">
          <span>타이머 · 시간이 다 되면 응답을 마감해요</span>
          <select className="lv-input" value={slide.timer ?? 0} onChange={(e) => onChange(Number(e.target.value) ? { ...slide, timer: Number(e.target.value) } : drop('timer'))}>
            {TIMERS.map((n) => (
              <option key={n} value={n}>
                {n ? `${n}초` : '타이머 없음'}
              </option>
            ))}
          </select>
        </label>
      )}
      {canImage && (
        <label className="lv-field">
          <span>이미지 (선택) · https 링크</span>
          <input
            className="lv-input"
            inputMode="url"
            placeholder="https://…"
            defaultValue={slide.image ?? ''}
            onBlur={(e) => {
              const v = e.target.value.trim()
              onChange(v && /^https:\/\//.test(v) ? { ...slide, image: v } : drop('image'))
            }}
          />
        </label>
      )}
      <label className="lv-field">
        <span>진행자 메모 · 진행 화면에만 보이고, 공유 화면이나 휴대폰에는 안 보여요</span>
        <textarea
          className="lv-input"
          style={{ minHeight: 70 }}
          maxLength={LIMITS.notes}
          value={slide.notes ?? ''}
          placeholder="진행 순서 메모: 할 말, 읽을 사람, 넘어갈 때"
          onChange={(e) => onChange(e.target.value ? { ...slide, notes: e.target.value } : drop('notes'))}
        />
      </label>
    </div>
  )
}

function Preview({ deck, slide, index }: { deck: Deck; slide: Slide; index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.4)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 1600))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <aside className="lv-preview" aria-label="미리 보기">
      <div className="lv-eyebrow is-plain">미리 보기 · 예시 응답</div>
      <div ref={ref} className="lv-preview-frame" style={{ ['--lv-scale' as string]: scale }} aria-hidden>
        <Stage
          title={deck.title}
          code="ABCD"
          host={joinHost()}
          url={joinUrl('ABCD')}
          slide={slide}
          index={index}
          count={deck.slides.length}
          results={sampleResults(slide)}
          showResults
          answered={20}
          participants={24}
          remaining={null}
          timerFraction={null}
        />
      </div>
      <p className="lv-muted" style={{ fontSize: 13, margin: 0 }}>
        ← → (또는 스페이스바)로 슬라이드를 넘겨요. R: 결과 공개 · V: 응답 받기/마감 · J: 참여 코드 · F: 전체 화면
      </p>
    </aside>
  )
}
