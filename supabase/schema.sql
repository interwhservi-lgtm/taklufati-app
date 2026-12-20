-- مخطط قاعدة البيانات لـ Supabase (PostgreSQL) — نظام حساب تكلفة الوجبات والتقارير
-- انسخ هذا الملف ونفّذه في SQL Editor داخل لوحة تحكم Supabase لتهيئة الجداول.

create extension if not exists "pgcrypto";

-- 1. جدول إعدادات التطبيق وروابط التواصل
create table if not exists public.app_settings (
  id text primary key default 'default',
  app_title text not null default 'تكلفتي — حساب تكلفة الوجبات والتقارير',
  currency text not null default 'د.ج',
  social_links jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. جدول المستخدمين (اسم المستخدم + كلمة المرور المشفرة + الدور)
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  username text not null unique,
  role text not null check (role in ('admin', 'storekeeper', 'head')),
  unit_name text not null default 'الوحدة الرئيسية',
  password_hash text not null,
  password_salt text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

-- 3. جدول التقارير اليومية للوجبات المقدمة (فطور / غداء / عشاء)
create table if not exists public.meal_reports (
  id text primary key,
  owner_id text not null,
  owner_name text not null,
  owner_username text not null,
  owner_role text not null check (owner_role in ('admin', 'storekeeper', 'head')),
  unit_name text not null,
  report_date date not null,
  breakfast jsonb not null default '{}'::jsonb,
  lunch jsonb not null default '{}'::jsonb,
  dinner jsonb not null default '{}'::jsonb,
  total_cooked integer not null default 0,
  total_served integer not null default 0,
  total_students integer not null default 0,
  total_amount numeric(14,2) not null default 0,
  avg_cost_per_student numeric(12,2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meal_reports_owner_date
  on public.meal_reports (owner_id, report_date desc);

-- 4. جدول اللقطة الموحدة للمزامنة السريعة من الخادم
create table if not exists public.zaad_workspace_state (
  id text primary key default 'meals_v2',
  version integer not null default 1,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
alter table public.app_users enable row level security;
alter table public.meal_reports enable row level security;
alter table public.zaad_workspace_state enable row level security;

-- ملاحظة: يتصل الخادم بمفتاح Service Role فقط، ما يضمن عزل تقارير كل مستخدم وفرض صلاحيات المدير بالكامل من جهة الخادم.
