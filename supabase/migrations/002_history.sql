set search_path=sentinel,public;
create table ipo_terms_history(ipo_id text references ipos,at timestamptz,source text references data_providers,received timestamptz default now(),profile jsonb not null, primary key(ipo_id,at,source));
alter table ipo_terms_history enable row level security;
create index on ipo_terms_history(ipo_id,received desc);
insert into migrations(version) values('002');
