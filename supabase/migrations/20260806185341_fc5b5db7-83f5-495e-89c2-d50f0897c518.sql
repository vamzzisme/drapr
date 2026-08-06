INSERT INTO public.user_roles (user_id, role)
VALUES ('4bdc2a35-a86f-4726-9f50-9870066f04fd', 'admin')
ON CONFLICT (user_id, role) DO NOTHING;