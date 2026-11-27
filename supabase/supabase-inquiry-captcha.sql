begin;

create table if not exists public.inquiry_visual_challenges (
  id uuid primary key,
  answer_hash text not null check (answer_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);
create index if not exists inquiry_visual_challenges_expiry
  on public.inquiry_visual_challenges (expires_at);
alter table public.inquiry_visual_challenges enable row level security;
revoke all on public.inquiry_visual_challenges from public, anon, authenticated;
grant select, insert, delete on public.inquiry_visual_challenges to service_role;


create or replace function public.public_application_lookup(
  p_outgoing_number text,
  p_identity_number text
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', a.outgoing_number,
    'outgoingNumber', a.outgoing_number,
    'idNumber', case when length(btrim(a.identity_number)) > 4
      then '•••• ' || right(btrim(a.identity_number), 4) end,
    'phone', case when length(btrim(a.record_data ->> 'phone')) > 4
      then '•••• ' || right(btrim(a.record_data ->> 'phone'), 4) end,
    'disbursementOfficer', a.record_data -> 'disbursementOfficer',
    'applicantKind', a.record_data -> 'applicantKind',
    'issueDate', a.record_data -> 'issueDate',
    'commercialRegistration', case when length(btrim(a.record_data ->> 'commercialRegistration')) > 4
      then '•••• ' || right(btrim(a.record_data ->> 'commercialRegistration'), 4) end,
    'authorizedRepresentative', a.record_data -> 'authorizedRepresentative',
    'entityAddress', a.record_data -> 'entityAddress',
    'clientName', a.record_data -> 'clientName',
    'serviceName', a.record_data -> 'serviceName',
    'requestedAmount', a.record_data -> 'requestedAmount',
    'serviceType', a.record_data -> 'serviceType',
    'entityType', a.record_data -> 'entityType',
    'entityName', a.record_data -> 'entityName',
    'businessActivity', a.record_data -> 'businessActivity',
    'createdAt', a.record_data -> 'createdAt',
    'status', a.record_data -> 'status',
    'approvalNo', a.record_data -> 'approvalNo',
    'approvedAmount', a.record_data -> 'approvedAmount',
    'currency', a.record_data -> 'currency',
    'approvedAt', a.record_data -> 'approvedAt',
    'approvedTerm', a.record_data -> 'approvedTerm',
    'approvalTerms', a.record_data -> 'approvalTerms',
    'city', a.record_data -> 'city',
    'approvalType', a.record_data -> 'approvalType',
    'decisionStage', a.record_data -> 'decisionStage',
    'disbursementRef', a.record_data -> 'disbursementRef',
    'disbursementStatus', a.record_data -> 'disbursementStatus',
    'approvalAuthority', a.record_data -> 'approvalAuthority'
  ))
  from public.applications a
  where (
      auth.role() = 'service_role'
      or (auth.role() = 'authenticated' and lower(auth.jwt() ->> 'email') = 'hamahcapitail.sa@gmail.com')
    )
    and a.outgoing_number = p_outgoing_number
    and nullif(btrim(p_identity_number), '') is not null
    and (
      translate(btrim(a.identity_number), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') = btrim(p_identity_number)
      or translate(btrim(a.record_data ->> 'commercialRegistration'), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') = btrim(p_identity_number)
    )
  limit 1;
$$;

revoke all on function public.public_application_lookup(text, text) from public, anon;
grant execute on function public.public_application_lookup(text, text) to authenticated, service_role;

commit;
