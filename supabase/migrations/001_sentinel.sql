create schema if not exists sentinel;
set search_path = sentinel,public;
create table if not exists migrations(version text primary key, installed_at timestamptz default now());
create table users(
 id uuid primary key default gen_random_uuid(), email text unique not null, verified boolean default false,
 password_hash text, challenge text, expires timestamptz, guest boolean default false, created timestamptz default now(), last_seen timestamptz default now()
);
create table sessions(token text primary key,user_id uuid references users on delete cascade,expires timestamptz not null);
create index on sessions(user_id);
create table user_preferences(user_id uuid primary key references users on delete cascade, data jsonb not null default '{}',unsubscribe_version int default 0);
create table user_roles(user_id uuid primary key references users on delete cascade,role text not null check(role in ('admin','user')));
create table data_providers(name text primary key, enabled boolean default true, demo boolean not null default false, last_attempt timestamptz, fails int default 0, retry_at timestamptz);
create table provider_health(id bigint generated always as identity primary key,provider text references data_providers,at timestamptz default now(),ok boolean,detail text);
create index on provider_health(provider,at desc);
create table ipos(
 id text primary key, profile jsonb not null,source text references data_providers,observed timestamptz not null,
 first_seen timestamptz default now(), updated timestamptz default now(), archived boolean default false, locked boolean default false);
create index on ipos((profile->>'close'));
create index on ipos((profile->>'category'),updated desc);
create table ipo_gmp_snapshots(ipo_id text references ipos, source text references data_providers,at timestamptz not null,received timestamptz default now(),paise bigint not null,disputed boolean default false,primary key(ipo_id,at,source));
create table ipo_subscription_snapshots(ipo_id text references ipos, source text references data_providers, at timestamptz not null,received timestamptz default now(),total numeric(18,5),qib numeric(18,5),nii numeric(18,5),retail numeric(18,5),primary key(ipo_id,at,source));
create table ipo_financials(ipo_id text references ipos, source text references data_providers,at timestamptz not null,year int, data jsonb not null,primary key(ipo_id,year,at,source));
create table ipo_documents(ipo_id text references ipos,source text references data_providers, at timestamptz not null,kind text,url text,excerpt text,primary key(ipo_id,kind,url,at));
create table ipo_listing_performance(ipo_id text primary key references ipos, source text references data_providers,at timestamptz not null,paise bigint,gain numeric(18,5));
create table market_snapshots(source text references data_providers,at timestamptz,sentiment numeric(5,2),primary key(at,source));
create table ipo_risk_scores(ipo_id text references ipos, at timestamptz default now(), data jsonb not null,primary key(ipo_id,at));
create table watchlists(user_id uuid references users on delete cascade,ipo_id text references ipos,primary key(user_id,ipo_id));
create table alert_rules(id uuid primary key default gen_random_uuid(),user_id uuid not null references users on delete cascade, ipo_id text references ipos, enabled boolean default true, data jsonb not null,created timestamptz default now(),unique(id,user_id));
create index on alert_rules(user_id,enabled);
create table alert_evaluation_state(rule_id uuid references alert_rules on delete cascade,ipo_id text references ipos, state jsonb,primary key(rule_id,ipo_id));
create table notification_deliveries(id uuid primary key default gen_random_uuid(),user_id uuid not null references users on delete cascade, created timestamptz default now(),due timestamptz default now(),status text default 'queued', attempts int default 0,body text not null,subject text not null, receipt text, error text,unique(id,user_id));
create index on notification_deliveries(status,due);
create index on notification_deliveries(user_id,created desc);
create table alert_events(id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
 rule_id uuid,ipo_id text references ipos,at timestamptz default now(),due timestamptz not null, message text,delivery_id uuid, dedup text unique not null,
 foreign key(rule_id,user_id) references alert_rules(id,user_id) on delete set null (rule_id),
 foreign key(delivery_id,user_id) references notification_deliveries(id,user_id));
create index on alert_events(user_id,at desc);
create index on alert_events(due) where delivery_id is null;
create table subscription_plans(id text primary key, monthly int check(monthly>=0), annual int check(annual>=0),alerts int check(alerts>=0),research int check(research>=0), monthly_id text,annual_id text);
insert into subscription_plans values ('Free',0,0,3,3),('Pro',12900,129000,30,30),('Premium',27900,279000,100,150);
create table user_subscriptions(user_id uuid primary key references users on delete cascade, plan text references subscription_plans, external_id text unique, status text, period text,expires timestamptz, last_event bigint default 0, pending text,checkout text);
create table payment_transactions(id text primary key,user_id uuid references users on delete set null, at timestamptz default now(),amount bigint, status text, invoice text);
create index on payment_transactions(user_id,at desc);
create table payment_events(id text primary key,at timestamptz default now());
create table portfolio_applications(id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,ipo_id text references ipos, data jsonb not null, created timestamptz default now(),unique(id,user_id));
create index on portfolio_applications(user_id);
create table portfolio_transactions(id uuid primary key default gen_random_uuid(), user_id uuid references users on delete cascade, application_id uuid, data jsonb,at timestamptz default now(),foreign key(application_id,user_id) references portfolio_applications(id,user_id) on delete cascade);
create table ai_usage(user_id uuid references users on delete cascade, day date, requests int default 0,primary key(user_id,day));
create table research_cache(key text primary key, data jsonb, at timestamptz default now());
create table audit_logs(id bigint generated always as identity primary key,user_id uuid references users on delete set null,at timestamptz default now(), action text, details jsonb);
create table system_jobs(id bigint generated always as identity primary key, at timestamptz default now(),status text,details jsonb);
create index on system_jobs(at desc);
create table limits(key text primary key,n int,expires timestamptz);
create table configuration(id boolean primary key default true check(id), data jsonb not null);
insert into configuration(data) values ('{"announcement":"","research":true,"alerts":true,"weights":[20,15,20,10,15,10,10]}');

-- Application services use a private, unexposed schema. The restricted role
-- has no membership for web users and no rights to operational tables.
do $$ begin
 if not exists(select from pg_roles where rolname='sentinel_reader') then create role sentinel_reader nologin; end if;
 execute format('grant sentinel_reader to %I',current_user);
end $$;
revoke all on schema sentinel from public;
grant usage on schema sentinel to sentinel_reader;
do $$ declare t text; begin
 for t in select tablename from pg_tables where schemaname='sentinel' loop
   execute format('alter table sentinel.%I enable row level security', t);
 end loop;
 foreach t in array array['user_preferences','user_roles','watchlists','alert_rules','alert_events','notification_deliveries','user_subscriptions','payment_transactions','portfolio_applications','portfolio_transactions','ai_usage'] loop
   execute format('create policy own on sentinel.%I for select to sentinel_reader using(user_id=nullif(current_setting(''sentinel.uid'',true),'''')::uuid)',t);
   execute format('grant select on sentinel.%I to sentinel_reader',t);
 end loop;
end $$;
insert into migrations(version) values ('001');
