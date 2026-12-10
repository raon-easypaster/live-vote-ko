/**
 * The console: the host's own window, never shared. Notes for this slide, what comes next, answers the word filter is
 * holding, every control, and a jump list. It fits a phone, so the host can run the session from their hand while
 * the laptop shares the presenter. The phone gets the host key from a QR code that only this window shows.
 */
import { useState, type ReactNode } from 'react'
import { ANSWERABLE, KIND_LABEL } from '../lib/deck'
import { useHostSession } from '../lib/hostSession'
import { consoleUrl, type Hosting } from '../lib/hostStore'
import { Qr } from '../components/Qr'
import { SlideResults } from '../components/Results'

export function Console({ hosting, themeBtn }: { hosting: Hosting; themeBtn: ReactNode }) {
  const { s, error, control, goto, remaining, approve, reject, actions } = useHostSession(hosting)
  const [handover, setHandover] = useState(false)
  if (!s)
    return (
      <div className="lv">
        <div className="lv-phone">
          <div className="lv-status is-quiet" style={{ marginTop: 24 }}>
            {error ? (error.status === 403 ? '이 브라우저의 진행자 키가 이 모임과 맞지 않아요.' : `모임에 연결할 수 없어요 (${error.error}). 다시 연결하는 중…`) : '연결하는 중…'}
          </div>
        </div>
      </div>
    )
  const slide = s.slide
  const next = s.deck.slides[s.index + 1]
  const answerable = ANSWERABLE.has(slide.kind)
  const paced = !!s.settings.paced
  return (
    <div className="lv">
      <main className="lv-console">
        <header className="lv-phone-top">
          <span>
            <b>{s.code}</b> · 진행 화면 · {s.participants}명 참여
          </span>
          <span className="lv-row">
            {remaining != null && (
              <span className={`lv-mono${remaining <= 5 ? ' lv-gold' : ''}`} aria-label="남은 시간(초)">
                {Math.max(0, Math.ceil(remaining))}초
              </span>
            )}
            {themeBtn}
          </span>
        </header>

        <section className="lv-console-now">
          <div className="lv-eyebrow">
            지금 · {s.index + 1} / {s.count} · {KIND_LABEL[slide.kind]}
            {answerable ? ` · 응답 ${s.answered}개` : ''}
          </div>
          <h1 className="lv-title" style={{ fontSize: 24 }}>
            {slide.title}
          </h1>
          {slide.notes ? (
            <p className="lv-console-notes">{slide.notes}</p>
          ) : (
            <p className="lv-muted" style={{ margin: 0, fontSize: 14 }}>
              이 슬라이드에는 메모가 없어요.
            </p>
          )}
        </section>

        <div className="lv-console-controls">
          <button className="lv-btn" onClick={() => goto(s.index - 1)} disabled={s.index === 0}>
            ← 이전
          </button>
          <button className="lv-btn is-ink" onClick={() => goto(s.index + 1)} disabled={s.index >= s.count - 1}>
            다음 →
          </button>
          {answerable && (
            <button className={`lv-btn${s.showResults ? ' is-on' : ''}`} onClick={() => control('results', { on: !s.showResults })}>
              {slide.kind === 'quiz'
                ? '정답 공개'
                : slide.kind === 'number'
                  ? s.showResults
                    ? '정답 숨기기'
                    : '정답 공개'
                  : s.showResults
                    ? '결과 숨기기'
                    : '결과 공개'}
            </button>
          )}
          {answerable && slide.kind !== 'quiz' && (
            <button className={`lv-btn${s.accepting ? ' is-on' : ''}`} onClick={() => control('accepting', { on: !s.accepting })}>
              {s.accepting ? '응답 마감' : '응답 받기'}
            </button>
          )}
          {slide.kind !== 'quiz' && slide.timer && !paced && (
            <button className="lv-btn" onClick={() => control('timer')}>
              {slide.timer}초 타이머 다시 시작
            </button>
          )}
        </div>

        {s.held.length > 0 && (
          <section className="lv-console-section">
            <div className="lv-eyebrow">단어 거르기에 걸린 확인 대기 응답 · {s.held.length}개</div>
            <ul className="lv-held">
              {s.held.map((h) => (
                <li key={h.id}>
                  <span>
                    <small>{h.id.startsWith('q:') ? '질문' : h.id.startsWith('w:') ? '단어' : '응답'}</small>
                    {h.text}
                  </span>
                  <button className="lv-btn is-small" onClick={() => approve(h.id)}>
                    보이기
                  </button>
                  <button className="lv-btn is-small is-quiet" onClick={() => reject(h.id)}>
                    숨기기
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(answerable || slide.kind === 'qa') && (
          <section className="lv-console-section lv-console-results">
            <div className="lv-eyebrow">화면에 보이는 내용{!s.showResults && answerable ? ' (지금은 사람들에게 결과를 숨긴 상태)' : ''}</div>
            <SlideResults slide={slide} results={s.results} compact host={{ qa: actions.qa, note: actions.note }} />
          </section>
        )}

        {paced && s.progress && (
          <section className="lv-console-section">
            <div className="lv-eyebrow">각자 진행 · 슬라이드별 응답 수</div>
            <ol className="lv-progress">
              {s.deck.slides.map((x, i) => (
                <li key={x.id} className={i === s.index ? 'is-on' : ''}>
                  <button onClick={() => goto(i)}>
                    <span className="lv-mono">{String(i + 1).padStart(2, '0')}</span>
                    <span>{x.title}</span>
                    <span className="lv-mono">{ANSWERABLE.has(x.kind) ? s.progress![i] : '–'}</span>
                    <i style={{ width: `${s.participants ? Math.min(100, ((s.progress![i] ?? 0) / s.participants) * 100) : 0}%` }} />
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        {next && (
          <section className="lv-console-section">
            <div className="lv-eyebrow">다음 순서 · {KIND_LABEL[next.kind]}</div>
            <p style={{ margin: 0, fontSize: 17 }}>{next.title}</p>
            {next.notes && <p className="lv-console-notes is-quiet">{next.notes}</p>}
          </section>
        )}

        {!paced && (
          <section className="lv-console-section">
            <div className="lv-eyebrow">바로 가기</div>
            <ol className="lv-jump">
              {s.deck.slides.map((x, i) => (
                <li key={x.id}>
                  <button className={i === s.index ? 'is-on' : ''} onClick={() => goto(i)}>
                    <span className="lv-mono">{String(i + 1).padStart(2, '0')}</span>
                    <span>{x.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="lv-console-section">
          <div className="lv-eyebrow">휴대폰으로 진행하기</div>
          {handover ? (
            <div className="lv-row" style={{ alignItems: 'flex-start', gap: 16 }}>
              <Qr value={consoleUrl(hosting, true)} size={180} label="QR 코드: 진행자 키가 담긴 이 진행 화면을 휴대폰에서 열어요" />
              <p className="lv-muted" style={{ margin: 0, fontSize: 13, maxWidth: '32ch' }}>
                이 코드에는 진행자 키가 담겨 있어요. 내 휴대폰으로 찍은 다음 숨겨 주세요. 사람들이 보는 화면에는 절대 띄우지 마세요.
              </p>
            </div>
          ) : (
            <button className="lv-btn is-small" style={{ justifySelf: 'start' }} onClick={() => setHandover(true)}>
              휴대폰용 QR 보이기 (이 창을 화면 공유하는 중에는 누르지 마세요)
            </button>
          )}
          {handover && (
            <button className="lv-btn is-small is-quiet" style={{ justifySelf: 'start' }} onClick={() => setHandover(false)}>
              QR 숨기기
            </button>
          )}
        </section>
        <div className="lv-row" style={{ justifyContent: 'space-between', padding: '8px 0 32px' }}>
          {s.phase === 'live' ? (
            <button className="lv-btn is-small is-quiet" onClick={() => confirm('모임을 마칠까요? 마치면 휴대폰에서 더 이상 응답을 받지 않아요.') && control('end')}>
              모임 마치기
            </button>
          ) : (
            <a className="lv-btn is-small is-ink" href={`/live/host?report=${s.code}`}>
              결과 보고서
            </a>
          )}
        </div>
      </main>
    </div>
  )
}
