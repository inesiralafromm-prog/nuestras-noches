-- La función de notificaciones usa el rol de servidor (service_role).
-- Este proyecto no le daba permisos de lectura/escritura sobre las tablas,
-- así que los avisos programados no veían nada y nunca enviaban.
grant select, insert, update, delete on public.families, public.members, public.docs, public.push_subscriptions, public.push_log, public.app_config to service_role;
