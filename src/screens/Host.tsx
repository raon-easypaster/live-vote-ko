/**
 * /live/host — the host's side.
 *
 *   /live/host                          the library: decks (shared by everyone with the admin key), templates, sessions
 *   /live/host?deck=<id>                the editor, with a live preview
 *   /live/host?code=<CODE>              the presenter: the screen you share
 *   /live/host?code=<CODE>&view=console the console: notes, next slide, held answers, controls. Open it in a second
 *                                       window or on your phone (its QR hands over the host key in the URL's #hash)
 *   /live/host?report=<CODE>            the report after a session
 *   /live/host?ballots=<CODE>           한국어판: 공식 투표 모드의 투표 번호 인쇄
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { KIND_LABEL, TEMPLATES, cleanDeck, uid, type Deck } from '../lib/deck'
import { BRAND, BrandMark } from '../brand'
import { joinHost, readJson, writeJson } from '../lib/api'
import { Console } from './Console'
import { Editor } from './Editor'
import { HOST_NAME, THEME, hostings, rememberHosting, useLibrary, type Hosting, type Saved } from '../lib/hostStore'
import { Presenter } from './Presenter'
import { Report } from './Report'
import { Ballots } from './Ballots'

function useRoute() {
  const read = () => new URLSearchParams(location.search)
  const [q, setQ] = useState(read)
  useEffect(() => {
    const on = () => setQ(read())
    addEventListener('popstate', on)
    return () => removeEventListener('popstate', on)
  }, [])
  const go = useCallback((search: string) => {
    history.pushState(null, '', `/live/host${search}`)
    setQ(read())
    scrollTo(0, 0)
  }, [])
  return { deck: q.get('deck'), code: q.get('code'), view: q.get('view'), report: q.get('report'), ballots: q.get('ballots'), go }
}

function useTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (readJson<string>(THEME, 'dark') === 'light' ? 'light' : 'dark'))
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-sds-theme', theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')
    writeJson(THEME, theme)
  }, [theme])
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }
}

/** A console opened from its QR carries the host key in the hash (#k=…): keep it in this browser, then drop it from the URL. */
function adoptHandover(code: string | null) {
  const k = new URLSearchParams(location.hash.slice(1)).get('k')
  if (!code || !k || !/^[0-9a-f]{48}$/.test(k)) return
  if (!hostings().some((h) => h.code === code)) rememberHosting({ code, token: k, title: '진행 중인 모임', at: Date.now() })
  history.replaceState(null, '', location.pathname + location.search)
}

function NoKey({ code, go }: { code: string; go: (s: string) => void }) {
  return (
    <div className="lv lv-host">
      <div className="lv-library">
        <div className="lv-error">이 브라우저에는 이 모임(참여 코드 {code})의 진행자 키가 없어요. 모임을 시작한 브라우저에서 발표하거나, 그 브라우저의 진행 화면에 있는 QR 코드를 휴대폰으로 찍어 주세요.</div>
        <button className="lv-btn" style={{ justifySelf: 'start' }} onClick={() => go('')}>
          보관함으로 돌아가기
        </button>
      </div>
    </div>
  )
}

export function Host() {
  const route = useRoute()
  adoptHandover(route.code)
  const theme = useTheme()
  const library = useLibrary()
  const [notice, setNotice] = useState('')
  const themeBtn = (
    <button className="lv-btn is-quiet is-small" onClick={theme.toggle} aria-label="밝은 화면과 어두운 화면 바꾸기">
      {theme.theme === 'dark' ? '밝게' : '어둡게'}
    </button>
  )

  if (route.ballots) {
    const h = hostings().find((x) => x.code === route.ballots)
    return h ? <Ballots hosting={h} onBack={() => route.go(`?code=${h.code}`)} themeBtn={themeBtn} /> : <NoKey code={route.ballots} go={route.go} />
  }
  if (route.report) {
    const h = hostings().find((x) => x.code === route.report)
    return h ? <Report hosting={h} onBack={() => route.go('')} themeBtn={themeBtn} /> : <NoKey code={route.report} go={route.go} />
  }
  if (route.code) {
    const h = hostings().find((x) => x.code === route.code)
    if (!h) return <NoKey code={route.code} go={route.go} />
    if (route.view === 'console') return <Console hosting={h} themeBtn={themeBtn} />
    return <Presenter hosting={h} onExit={() => route.go('')} onReport={() => route.go(`?report=${h.code}`)} themeBtn={themeBtn} />
  }

  const editing = route.deck ? library.decks.find((d) => d.id === route.deck) : undefined
  if (editing)
    return (
      <Editor
        key={editing.id}
        saved={editing}
        themeBtn={themeBtn}
        shared={library.status === 'shared'}
        onSave={(deck) => library.update(editing.id, deck)}
        onBack={() => route.go('')}
        onLive={(h: Hosting) => {
          rememberHosting(h)
          route.go(`?code=${h.code}`)
        }}
      />
    )

  const create = (deck: Deck) => {
    const id = uid()
    library.add({ id, deck, updated: Date.now(), by: readJson<string>(HOST_NAME, '') })
    route.go(`?deck=${id}`)
  }
  return (
    <div className="lv lv-host">
      <header className="lv-hostbar">
        <div className="lv-brand">
          <BrandMark />
          <span>{BRAND.name} · 진행자</span>
        </div>
        <div className="lv-hostbar-actions">
          <ImportButton onDeck={create} onError={setNotice} />
          {themeBtn}
        </div>
      </header>
      <main className="lv-library">
        {notice && (
          <div className="lv-error lv-notice" role="alert">
            {notice}
            <button className="lv-btn is-small is-quiet" onClick={() => setNotice('')}>
              닫기
            </button>
          </div>
        )}
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="lv-eyebrow">투표 · 단어 구름 · 퀴즈 · 질문을 모임에서 함께</div>
          <h1 className="lv-title">모두의 목소리를 화면에 모아요.</h1>
          <p className="lv-serif lv-muted" style={{ margin: 0, fontSize: 17, maxWidth: '60ch', lineHeight: 1.5 }}>
            슬라이드 모음을 만들고 [시작하기]를 누른 뒤 발표 화면을 띄우세요. 사람들은 휴대폰으로 {joinHost()} 주소에 들어가 화면 구석의 참여 코드를 넣으면 돼요. 진행은
            두 번째 화면이나 휴대폰에 띄운 진행 화면에서 하면 돼요.
          </p>
        </div>

        <Sessions go={route.go} />

        <section className="lv-section">
          <div className="lv-sectionhead">
            <div className="lv-eyebrow">슬라이드 모음</div>
            <LibraryStatus library={library} />
          </div>
          {library.decks.length === 0 ? (
            <p className="lv-muted" style={{ margin: 0 }}>
              아직 없어요. 아래 견본으로 시작해 보세요.
            </p>
          ) : (
            <div className="lv-grid">
              {library.decks.map((d) => (
                <DeckTile
                  key={d.id}
                  saved={d}
                  onOpen={() => route.go(`?deck=${d.id}`)}
                  onDuplicate={() => create(structuredClone({ ...d.deck, title: `${d.deck.title} (사본)` }))}
                  onDelete={() => library.remove(d.id)}
                />
              ))}
            </div>
          )}
        </section>

        <section className="lv-section">
          <div className="lv-sectionhead">
            <div className="lv-eyebrow">견본으로 시작하기</div>
          </div>
          <div className="lv-grid">
            {TEMPLATES.map((t) => (
              <Tile key={t.id} meta={slideCount(t.deck().slides.length)} title={t.name} go="견본 쓰기" onGo={() => create(t.deck())}>
                <p>{t.blurb}</p>
              </Tile>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

const slideCount = (n: number) => `슬라이드 ${n}장`

/**
 * One card for sessions, decks and templates. The whole card is its main action (the go button's ::after covers it);
 * the quieter actions sit on the same line at the right of the foot, so the buttons never wrap into rows.
 */
function Tile({
  meta,
  title,
  go,
  onGo,
  more,
  foot,
  children,
}: {
  meta: string
  title: string
  go: string
  onGo: () => void
  more?: ReactNode
  foot?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="lv-tile">
      <div className="lv-tile-body">
        <span className="lv-tile-meta">{meta}</span>
        <h2>{title}</h2>
        {children}
      </div>
      <div className="lv-tile-foot">
        {foot ?? (
          <>
            <button className="lv-tile-go" onClick={onGo}>
              {go}
              <span className="lv-tile-arrow" aria-hidden>
                →
              </span>
            </button>
            {more && <div className="lv-tile-more">{more}</div>}
          </>
        )}
      </div>
    </div>
  )
}

/** The sessions this browser hosts, newest first: one row of them, the rest behind "Show all". */
function Sessions({ go }: { go: (s: string) => void }) {
  const [all, setAll] = useState(false)
  const sessions = hostings()
  if (sessions.length === 0) return null
  const ROW = 4
  return (
    <section className="lv-section">
      <div className="lv-sectionhead">
        <div className="lv-eyebrow">내 모임</div>
        {sessions.length > ROW && (
          <button className="lv-btn is-small is-quiet" onClick={() => setAll(!all)}>
            {all ? '줄여 보기' : `모두 보기 (${sessions.length}개)`}
          </button>
        )}
      </div>
      <div className="lv-grid">
        {(all ? sessions : sessions.slice(0, ROW)).map((h) => (
          <Tile
            key={h.code}
            meta={new Date(h.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            title={h.title}
            go="발표하기"
            onGo={() => go(`?code=${h.code}`)}
            more={<button onClick={() => go(`?report=${h.code}`)}>결과 보고서</button>}
          >
            <span className="lv-tile-code">{h.code}</span>
          </Tile>
        ))}
      </div>
    </section>
  )
}

/** A saved deck. Delete asks on the card itself, not in a browser dialog. */
function DeckTile({ saved, onOpen, onDuplicate, onDelete }: { saved: Saved; onOpen: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (!asking) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAsking(false)
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [asking])
  const { deck } = saved
  const kinds = deck.slides.map((s) => KIND_LABEL[s.kind]).join(' · ')
  const chips = [deck.settings?.paced && '각자 진행', deck.settings?.hold && '단어 거르기'].filter(Boolean)
  return (
    <Tile
      meta={[slideCount(deck.slides.length), new Date(saved.updated).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }), saved.by].filter(Boolean).join(' · ')}
      title={deck.title}
      go="열기"
      onGo={onOpen}
      more={
        <>
          <button onClick={onDuplicate}>복제</button>
          <button onClick={() => setAsking(true)}>삭제</button>
        </>
      }
      foot={
        asking ? (
          // The confirm sits on the left, away from where Delete was, so a double click lands on Keep.
          <div className="lv-tile-more lv-tile-ask">
            <button className="is-strong" onClick={onDelete}>
              완전히 삭제
            </button>
            <button autoFocus onClick={() => setAsking(false)}>
              남겨 두기
            </button>
          </div>
        ) : undefined
      }
    >
      <p className="lv-tile-kinds" title={kinds}>
        {kinds}
      </p>
      {chips.length > 0 && (
        <div className="lv-chips">
          {chips.map((c) => (
            <span key={c as string}>{c}</span>
          ))}
        </div>
      )}
    </Tile>
  )
}

/** Where the decks live. One quiet line; the key field opens only when asked for. */
function LibraryStatus({ library }: { library: ReturnType<typeof useLibrary> }) {
  const [key, setKey] = useState('')
  const [open, setOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const [name, setName] = useState(() => readJson<string>(HOST_NAME, ''))
  if (library.status === 'shared')
    return (
      <div className="lv-libstatus">
        <span className="lv-dot is-on" aria-hidden />
        공유 보관함 · 저장하는 사람
        <input
          className="lv-input"
          placeholder="내 이름"
          aria-label="내 이름 (내가 저장한 슬라이드 모음에 표시돼요)"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            writeJson(HOST_NAME, e.target.value.slice(0, 40))
          }}
        />
      </div>
    )
  if (library.status === 'loading') return <div className="lv-libstatus">연결하는 중…</div>
  if (library.status === 'local') return <div className="lv-libstatus">이 브라우저에만 저장 · 공유 보관함에 연결할 수 없어요</div>
  if (!open)
    return (
      <div className="lv-libstatus">
        이 브라우저에만 저장
        <button className="lv-btn is-small" onClick={() => setOpen(true)}>
          공유 보관함 연결
        </button>
      </div>
    )
  return (
    <form
      className="lv-libstatus"
      onSubmit={(e) => {
        e.preventDefault()
        if (!key.trim()) return
        setTried(true)
        library.setKey(key.trim())
      }}
    >
      {tried && <span className="lv-libstatus-error">관리자 키가 맞지 않아요.</span>}
      <input className="lv-input" type="password" placeholder="관리자 키" aria-label="관리자 키" autoFocus value={key} onChange={(e) => setKey(e.target.value)} />
      <button className="lv-btn is-small is-ink" disabled={!key.trim()}>
        연결
      </button>
      <button
        type="button"
        className="lv-btn is-small is-quiet"
        onClick={() => {
          setOpen(false)
          setTried(false)
        }}
      >
        취소
      </button>
    </form>
  )
}

function ImportButton({ onDeck, onError }: { onDeck: (d: Deck) => void; onError: (message: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button className="lv-btn is-small is-quiet" onClick={() => ref.current?.click()}>
        JSON 가져오기
      </button>
      <input
        ref={ref}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            const raw = JSON.parse(await f.text()) as unknown
            const deck = cleanDeck((raw as { deck?: unknown })?.deck ?? raw)
            if (!deck) throw new Error()
            onError('')
            onDeck(deck)
          } catch {
            onError(`${f.name} 파일은 슬라이드 모음 파일이 아니에요.`)
          }
        }}
      />
    </>
  )
}
