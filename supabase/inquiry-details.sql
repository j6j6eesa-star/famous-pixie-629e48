begin;

create or replace function public.public_application_lookup(
  p_outgoing_number text,
  p_identity_number text
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', a.outgoing_number,
    'outgoingNumber', a.outgoing_number,
    'maskedIdentityNumber', case when ids.identity_number <> '' then
      '••••' || case when length(ids.identity_number) > 4 then ' ' || right(ids.identity_number, 4) else '' end
    end,
    'maskedPhone', case when ids.phone <> '' then
      '••••' || case when length(ids.phone) > 4 then ' ' || right(ids.phone, 4) else '' end
    end,
    'maskedCommercialRegistration', case when ids.registration <> '' then
      '••••' || case when length(ids.registration) > 4 then ' ' || right(ids.registration, 4) else '' end
    end,
    'publicDisbursementOfficer', case when a.record_data -> 'showDisbursementOfficer' = 'true'::jsonb
      then nullif(btrim(a.record_data ->> 'disbursementOfficer'), '') end
  )) || (
    select coalesce(jsonb_object_agg(field.key, field.value), '{}'::jsonb)
    from jsonb_each(a.record_data) as field
    where field.key in (
      'clientName', 'entityName', 'entityType', 'applicantKind', 'city',
      'issueDate', 'createdAt', 'approvalNo', 'approvalType', 'approvalStatus',
      'decisionStage', 'status', 'approvedAt', 'approvedAmount', 'currency',
      'serviceType', 'serviceName', 'financingType', 'approvedTerm',
      'approvedTermUnit', 'disbursementRef', 'disbursementStatus',
      'approvalAuthority', 'requestedAmount', 'businessActivity'
    )
  )
  from public.applications a
  cross join lateral (
    select translate(btrim(a.identity_number), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') as identity_number,
           translate(btrim(a.record_data ->> 'commercialRegistration'), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') as registration,
           regexp_replace(a.record_data ->> 'phone', '[^0-9٠-٩۰-۹]', '', 'g') as phone
  ) ids
  where a.outgoing_number = btrim(p_outgoing_number)
    and nullif(btrim(p_identity_number), '') is not null
    and btrim(p_identity_number) in (ids.identity_number, ids.registration);
$$;

revoke all on function public.public_application_lookup(text, text) from public, anon, authenticated;
grant execute on function public.public_application_lookup(text, text) to service_role;

notify pgrst, 'reload schema';
commit;
