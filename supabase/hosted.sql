-- Optional passwordless web transport on Supabase. All functions run as caller.
-- Keep sentinel out of the list of exposed Data API schemas.
grant usage on schema sentinel to anon,authenticated;
grant select(id,profile,observed,source,archived) on sentinel.ipos to anon,authenticated;
create policy published on sentinel.ipos for select to anon,authenticated using (not archived and source = 'Approved public summary');
grant select(id,monthly,annual,alerts,research) on sentinel.subscription_plans to anon,authenticated;
create policy prices on sentinel.subscription_plans for select to anon,authenticated using (id in ('Free','Pro','Premium'));
grant select on sentinel.configuration to anon, authenticated;
create policy flags on sentinel.configuration for select to anon,authenticated using(id);
grant select(ipo_id,source,at,paise,disputed) on sentinel.ipo_gmp_snapshots to anon,authenticated;
grant select(ipo_id,source,at,total,retail,qib,nii) on sentinel.ipo_subscription_snapshots to anon,authenticated;
create policy visible_quotes on sentinel.ipo_gmp_snapshots for select to anon,authenticated using(exists(select 1 from sentinel.ipos where id=ipo_id));
create policy visible_bids on sentinel.ipo_subscription_snapshots for select to anon,authenticated using(exists(select 1 from sentinel.ipos where id=ipo_id));
-- Keep licensed feeds on the private server connection. Only display approved public summaries here.
create or replace function public.sentinel_board() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'config',(select data from sentinel.configuration where id),
 'plans',(select jsonb_agg(jsonb_build_object('id',id,'monthly',monthly,'annual',annual,'alerts',alerts,'research',research) order by monthly) from sentinel.subscription_plans),
 'ipos',coalesce((select jsonb_agg(i.profile||jsonb_build_object('observed',i.observed,'source',i.source,'first',i.observed,'fin','[]'::jsonb,'docs','[]'::jsonb,
 'g',coalesce((select jsonb_agg(g order by at) from (select at,source,paise as gmp,disputed from sentinel.ipo_gmp_snapshots where ipo_id=i.id order by at desc limit 100)g),'[]'::jsonb),
 's',coalesce((select jsonb_agg(jsonb_strip_nulls(to_jsonb(s)) order by at) from (select at,source,total,retail,qib,nii from sentinel.ipo_subscription_snapshots where ipo_id=i.id order by at desc limit 100)s),'[]'::jsonb)))
 from (select id,profile,observed,source from sentinel.ipos where not archived and source='Approved public summary' order by observed desc limit 100)i),'[]'::jsonb))
$$;
revoke execute on function public.sentinel_board() from public;
grant execute on function public.sentinel_board() to anon, authenticated;

grant insert(id,email,verified),select(id) on sentinel.users to authenticated;
create policy my_profile on sentinel.users for select to authenticated using (id=(select auth.uid()));
create policy confirmed_account on sentinel.users for insert to authenticated with check (id=(select auth.uid()) and email=(select auth.jwt()->>'email') and verified and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false');
grant select,insert,update on sentinel.user_preferences to authenticated;
grant select,insert,delete on sentinel.watchlists to authenticated;
grant select,insert,update,delete on sentinel.alert_rules,sentinel.portfolio_applications to authenticated;
grant select on sentinel.alert_events,sentinel.notification_deliveries to authenticated;
do $$ declare t text; begin
 foreach t in array array['user_preferences','watchlists','alert_rules','portfolio_applications','alert_events','notification_deliveries'] loop
 execute format('create policy my_account on sentinel.%I for all to authenticated using (user_id=(select auth.uid())) with check(user_id=(select auth.uid()))',t);
 end loop;
end $$;
create or replace function public.sentinel_account(action text, payload jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u uuid:=auth.uid(); d jsonb:=payload->'data'; target uuid:=(payload->>'id')::uuid; p jsonb;
begin
 if u is null or length(payload::text)>8192 then raise exception 'Invalid request';end if;
 insert into sentinel.users(id,email,verified) values(u,auth.jwt()->>'email',true) on conflict(id) do nothing;
 insert into sentinel.user_preferences(user_id) values(u) on conflict do nothing;
 select data into p from sentinel.user_preferences where user_id=u for update;
 if action='state' then
 return jsonb_build_object(
 'prefs',p,'watch',coalesce((select jsonb_agg(ipo_id) from sentinel.watchlists where user_id=u),'[]'::jsonb),
 'positions',coalesce((select jsonb_agg(data||jsonb_build_object('id',id)) from sentinel.portfolio_applications where user_id=u),'[]'::jsonb),
 'rules',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'enabled',enabled)) from sentinel.alert_rules where user_id=u),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(x) from (select e.at,e.message,coalesce(m.status,'scheduled') as status from sentinel.alert_events e left join sentinel.notification_deliveries m on m.id=e.delivery_id where e.user_id=u order by e.at desc limit 100)x),'[]'::jsonb),
 'mail',coalesce((select jsonb_agg(x) from (select id,subject,created,status,body from sentinel.notification_deliveries where user_id=u order by created desc limit 20)x),'[]'::jsonb));
 elsif action='prefs' and jsonb_typeof(d)='object' then
 update sentinel.user_preferences set data=d,unsubscribe_version=unsubscribe_version+case when data->'consent' is distinct from d->'consent' then 1 else 0 end where user_id=u;
 elsif action='watch' then
 if (payload->>'on')::boolean then insert into sentinel.watchlists values(u,payload->>'ipo') on conflict do nothing;
 else delete from sentinel.watchlists where user_id=u and ipo_id=payload->>'ipo';end if;
 elsif action='rule' and jsonb_array_length(d->'conditions') between 1 and 10 and d->>'join' in ('AND','OR') then
 if (select count(*) from sentinel.alert_rules where user_id=u and enabled and id is distinct from target)>=3 and (payload->>'enabled')::boolean then raise exception 'Rule limit';end if;
 if (payload->>'consent')::boolean then update sentinel.user_preferences set data=data||'{"consent":true}'::jsonb where user_id=u; end if;
 if target is null then insert into sentinel.alert_rules(user_id,ipo_id,enabled,data) values(u,d->>'ipo',(payload->>'enabled')::boolean,d);
 else update sentinel.alert_rules set enabled=(payload->>'enabled')::boolean,data=d,ipo_id=d->>'ipo',created=now() where id=target and user_id=u; end if;
 elsif action='removeRule' then delete from sentinel.alert_rules where user_id=u and id=target;
 elsif action='position' and d->>'status' in ('Pending','Allotted','Not allotted','Withdrawn') then
 if target is null then insert into sentinel.portfolio_applications(user_id,ipo_id,data) values(u,d->>'ipo',d);
 else update sentinel.portfolio_applications set data=d,ipo_id=d->>'ipo' where id=target and user_id=u; end if;
 elsif action='removePosition' then delete from sentinel.portfolio_applications where user_id=u and id=target;
 else raise exception 'Unsupported action';end if;
 return '{}'::jsonb;
end $$;
revoke execute on function public.sentinel_account(text,jsonb) from public,anon;
grant execute on function public.sentinel_account(text,jsonb) to authenticated;
notify pgrst,'reload schema';
