update public.system_setting
set setting_value = '["Draft", "Booked", "Loaded", "On Water", "Customs Clear", "Arrived at Port", "Delivered", "Cancelled"]'::jsonb
where setting_key = 'purchasing_container_statuses'
  and setting_value = '["Draft", "Booked", "Loaded", "On Water", "Customs Cleared", "Delivered", "Cancelled"]'::jsonb;

update public.system_setting
set default_value_json = '["Draft", "Booked", "Loaded", "On Water", "Customs Clear", "Arrived at Port", "Delivered", "Cancelled"]'::jsonb
where setting_key = 'purchasing_container_statuses';
