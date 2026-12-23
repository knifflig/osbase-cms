-- Test fixture only. In a Supabase project the Realtime service creates these objects; the bare
-- database image used by scripts/db-test.sh has an empty realtime schema. Just enough of
-- realtime.messages, realtime.topic() and realtime.send() (as Realtime has them on the dev stack) for
-- the change broadcasts of the setup SQL (cms.broadcast) and its policy on realtime.messages.
create schema if not exists realtime;
create table if not exists realtime.messages (
  topic       text not null,
  extension   text not null,
  payload     jsonb,
  event       text,
  private     boolean default false,
  updated_at  timestamp not null default timezone('utc', clock_timestamp()),
  inserted_at timestamp not null default timezone('utc', clock_timestamp()),
  id          uuid not null default gen_random_uuid(),
  primary key (id, inserted_at)
);
alter table realtime.messages enable row level security;
create or replace function realtime.topic() returns text
language sql stable as $$
  select nullif(current_setting('realtime.topic', true), '')::text;
$$;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true)
returns void
language plpgsql as $$
declare
  generated_id uuid;
  final_payload jsonb;
begin
  begin
    generated_id := gen_random_uuid();
    if jsonb_typeof(payload) <> 'object' or payload ? 'id' then
      final_payload := payload;
    else
      final_payload := jsonb_set(payload, '{id}', to_jsonb(generated_id));
    end if;
    execute format('set local realtime.topic to %L', topic);
    insert into realtime.messages (id, payload, event, topic, private, extension)
    values (generated_id, final_payload, event, topic, private, 'broadcast');
  exception
    when others then
      raise warning 'WarnSendingBroadcastMessage: %', sqlerrm;
  end;
end;
$$;
-- as in a Supabase project: the API roles reach realtime.messages, row level security decides what they see
grant usage on schema realtime to anon, authenticated;
grant select on realtime.messages to anon, authenticated;
