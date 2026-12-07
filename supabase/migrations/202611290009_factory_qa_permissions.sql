insert into public.permission (permission_code, permission_area, name, description, permission_action, is_sensitive)
values
  ('purchasing.factory_qa.edit', 'purchasing', 'Edit Factory QA',
    'Record inspection samples, results, corrections, and evidence, and finalize Factory QA inspections.', 'edit', true),
  ('purchasing.factory_qa.report.send', 'purchasing', 'Send Factory QA Reports',
    'Send Factory QA report PDFs from the ERP. This permission does not grant inspection editing.', 'send', true)
on conflict (permission_code) do nothing;

-- Assign Edit or Approve/Post for editing, and Approve/Post for sending, through
-- the ERP role system. Creating these entries does not grant them to any role.
