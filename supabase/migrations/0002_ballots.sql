-- 한국어판(live-vote-ko): 공식 투표 모드의 1회용 투표 번호. 0001_live.sql 다음에 SQL Editor 에서 한 번 실행합니다.
-- 두 번 실행해도 괜찮습니다.
--
-- 무기명을 지키려고 일부러 "누가(어느 휴대폰이) 이 번호를 썼는지"와 "언제 썼는지"를 저장하지 않습니다.
-- 남는 것은 번호와 사용 여부뿐입니다. RLS 를 켜고 정책을 두지 않아서, 서버 함수(비밀 키)만 읽고 씁니다.

create table if not exists public.live_ballots (
  session_code text not null references public.live_sessions (code) on delete cascade,
  ballot text not null check (ballot ~ '^[0-9]{8}$'),
  used boolean not null default false,
  primary key (session_code, ballot)
);

alter table public.live_ballots enable row level security;
