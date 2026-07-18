-- ============================================================
--  battery-coach · 점검 이력 테이블 생성 스크립트
--  Supabase 대시보드 → SQL Editor 에 붙여넣고 [Run] 하세요.
-- ============================================================

-- 1) 테이블 생성
create table if not exists public.inspections (
  id          uuid        primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  customer    text,        -- 고객명 / 차량번호
  vehicle     text,        -- 차종
  soh         numeric,     -- SOH (%)
  max_dev     numeric,     -- 셀 최대 편차 (V)
  memo        text         -- 메모
);

-- 2) 행 수준 보안(RLS) 켜기
alter table public.inspections enable row level security;

-- 3) 공개(anon) 키로 읽기/쓰기 허용
--    ※ 이 설정은 앱을 쓰는 누구나 이력을 읽고 쓸 수 있게 합니다.
--      매장 내부용으로는 편리하지만, 민감정보는 저장하지 마세요.
drop policy if exists "anon read"   on public.inspections;
drop policy if exists "anon insert" on public.inspections;

create policy "anon read"
  on public.inspections for select
  to anon using (true);

create policy "anon insert"
  on public.inspections for insert
  to anon with check (true);
