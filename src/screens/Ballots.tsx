/**
 * 한국어판: /live/host?ballots=<CODE> — 공식 투표 모드의 투표 번호를 인쇄하는 화면.
 *
 * 한 장에 투표권 하나: 휴대폰 카메라로 찍으면 참여 코드와 투표 번호가 함께 들어가는 QR, 그리고 손으로 칠 수 있는 숫자.
 * 잘라서 섞은 뒤 한 장씩 나눠 드리면, 누가 어떤 번호를 받았는지 아무도 모릅니다(무기명).
 */
import { useEffect, useState, type ReactNode } from 'react'
import { BRAND } from '../brand'
import { joinHost, live, type ApiError } from '../lib/api'
import type { Hosting } from '../lib/hostStore'
import { Qr } from '../components/Qr'

export function Ballots({ hosting, onBack, themeBtn }: { hosting: Hosting; onBack: () => void; themeBtn: ReactNode }) {
  const { code, token, title } = hosting
  const [data, setData] = useState<{ ballots: string[]; used: number } | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let stop = false
    const load = () =>
      live
        .ballots(code, token)
        .then((d) => !stop && setData(d))
        .catch((e: ApiError) => !stop && setErr(e.status === 403 ? '이 브라우저에는 이 모임의 진행자 키가 없어요.' : '투표 번호를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'))
    load()
    const t = setInterval(load, 5000)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [code, token])

  const url = (b: string) => `${location.origin}/live?c=${code}&b=${b}`
  const spaced = (b: string) => `${b.slice(0, 4)} ${b.slice(4)}`

  return (
    <div className="lv lv-host lv-ballots">
      <header className="lv-ballots-bar">
        <button className="lv-btn is-quiet is-small" onClick={onBack} aria-label="돌아가기">
          ←
        </button>
        <span>
          투표 번호 · {title} · 참여 코드 <b>{code}</b>
        </span>
        <span className="lv-ballots-count">{data ? `${data.ballots.length}장 중 ${data.used}장 사용` : ''}</span>
        <button className="lv-btn is-small is-ink" onClick={() => print()} disabled={!data?.ballots.length}>
          인쇄하기
        </button>
        {themeBtn}
      </header>
      <p className="lv-ballots-help">
        인쇄한 뒤 한 장씩 잘라 <b>섞어서</b> 나눠 드리세요. 누가 어떤 번호를 받았는지 적어 두지 마세요. 그래야 무기명이 지켜져요. 번호 하나로 한 사람만 들어올
        수 있어요.
      </p>
      {err && <div className="lv-error">{err}</div>}
      {!data && !err && <div className="lv-status is-quiet">불러오는 중…</div>}
      {data && data.ballots.length === 0 && <div className="lv-status is-quiet">이 모임은 공식 투표 모드가 아니에요.</div>}
      <div className="lv-ballots-grid">
        {data?.ballots.map((b) => (
          <section className="lv-ballot" key={b}>
            <div className="lv-ballot-head">
              <b>{BRAND.name}</b> · 투표권
            </div>
            <div className="lv-ballot-title">{title}</div>
            <div className="lv-ballot-body">
              <Qr value={url(b)} size={104} label={`투표 QR 코드 ${spaced(b)}`} />
              <dl>
                <dt>참여 코드</dt>
                <dd>{code}</dd>
                <dt>투표 번호</dt>
                <dd>{spaced(b)}</dd>
              </dl>
            </div>
            <p className="lv-ballot-how">휴대폰 카메라로 QR을 찍으세요. 또는 {joinHost()} 에 두 번호를 넣으세요. 한 번만 쓸 수 있어요.</p>
          </section>
        ))}
      </div>
    </div>
  )
}
