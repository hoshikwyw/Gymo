-- Front-desk staff accounts. A new enum value cannot be used in the transaction that adds it,
-- so it gets its own migration; 20261227000001_staff_access.sql gives staff their access.
alter type public.app_role add value if not exists 'staff';
