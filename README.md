# Nuestras noches

Aplicación web instalable (PWA) para que una familia registre y acompañe el sueño de su bebé: siestas, noches, despertares y tomas, línea de tiempo de 24 h, estadísticas, un programa gradual de 21 días, biblioteca educativa con fuentes, asistente nocturno, organización entre cuidadores y notificaciones push.

Herramienta educativa y de organización familiar. **No es un dispositivo médico y no reemplaza al pediatra.**

## Arquitectura

| Parte | Dónde | Notas |
|---|---|---|
| Interfaz (React 19 + Vite + Tailwind 4) | GitHub Pages | Estática. Rutas por `#hash`. Instalable (manifest + service worker). |
| Datos y cuentas | Supabase (Postgres + Auth + Realtime) | Una fila por documento en `docs`, con permisos por familia (RLS). |
| Notificaciones push | Supabase Edge Function `notify` + `pg_cron` + `pg_net` | Web Push con claves VAPID. |

**El código es público; los datos no.** El repositorio no contiene datos de ninguna familia. La URL y la clave *publishable* de Supabase que van en `.env.production` son públicas por diseño: lo que protege los datos son las políticas RLS. Las claves privadas (VAPID, secreto de la función, clave `secret` de Supabase) viven solo como secretos de Supabase y nunca en el frontend ni en git (`server.secret` está en `.gitignore`).

### Cuentas y familias

- Cada persona entra con correo y contraseña (Supabase Auth; el correo se confirma una vez).
- La primera persona crea el espacio familiar (`create_family`) y obtiene un **código de invitación** de 8 caracteres. Las demás se unen con `join_family(código)` o con el enlace `?codigo=XXXX`.
- `is_member(family_id)` decide todo: solo los miembros leen y escriben `docs` de su familia. Verificado con pruebas contra el proyecto real: otra persona no ve, no escribe ni ve el código; sin sesión no se ve nada; `push_log` y `app_config` son inaccesibles desde la app.

### Modelo de datos (`docs.path`)

- `family/profile`: bebé, rutina de partida, miembros y apodos.
- `months/{YYYY-MM}/events/{id}`: registros (siesta, noche, despertar, toma, comida, intento de conciliación, llanto, observación, cambio de rutina, relevo). Historial de cambios dentro del registro (últimos 30) y borrado suave (`deleted`).
- `program/state`, `programDays/{n}`, `routines/{id}`, `routineRuns/{fecha}__{rutina}`, `tasks/{id}`, `shifts/{id}`, `notes/{id}`.
- `data/users/{uid}/prefs`: preferencias de cada persona (modo nocturno, avisos, horario de silencio).

La app carga los documentos de la familia en memoria, escucha cambios por Realtime y guarda una copia en IndexedDB para abrir sin conexión. Las escrituras que fallan por falta de conexión quedan en una cola (`nn-outbox`) y se reintentan.

### Notificaciones

- **Al registrar** un despertar o un relevo (disparador en `docs`): relevo → a quien recibe el turno; despertar → a la otra persona, solo si activó ese aviso.
- **Cada 5 minutos** (`pg_cron`): registro abierto hace demasiado, "lleva un rato despierto" (orientativo), se acerca la rutina, empieza un turno, actividad del programa pendiente.
- Cada persona elige qué avisos recibe y un horario de silencio. `push_log` evita repetir avisos.
- En iPhone funcionan solo con la app agregada a la pantalla de inicio (iOS 16.4 o posterior) y abierta desde el ícono.

### Hora

Todo se calcula en hora de Uruguay (UTC−3 fija, sin horario de verano desde 2015).

## Desarrollo

```bash
npm install
npm run dev        # sin variables de Supabase usa un modo local de prueba (localStorage + BroadcastChannel)
npm test           # pruebas de cálculos (vitest)
npm run build
```

En modo local, `?as=u_dev_fede` simula una segunda persona en otra pestaña.

## Publicar

- **Interfaz:** cada push a `main` ejecuta `.github/workflows/deploy.yml` (pruebas + build + GitHub Pages).
- **Base de datos:** `npx supabase db push --remote` aplica `supabase/migrations/`.
- **Función:** `npx supabase functions deploy notify --use-api`.
- **Secretos de la función:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NOTIFY_SECRET`, `APP_URL` (`npx supabase secrets set --env-file server.secret`). La URL de la función y `NOTIFY_SECRET` también van en la tabla `app_config` para que la base pueda llamarla.

## Contenido

- El programa y los artículos parten de los materiales del curso que usa la familia, revisados contra guías de la AAP, el NHS y la OMS/UNICEF. Se quitó lo inseguro (objetos en la cuna antes del año, productos con peso, envolver a los 6 meses, etc.) y se marca como "orientación del curso, evidencia limitada" lo que no tiene respaldo (ventanas de sueño exactas, "regla de las 13 h", pico de melatonina).
- Nunca se recomienda dejar llorar, quitar tomas nocturnas de forma automática, forzar horarios ni medicación.
- Señales de alarma con el 911 (Uruguay).

## Costos

Plan gratuito de Supabase y GitHub Pages: US$0. Límites del plan gratuito de Supabase: el proyecto se pausa tras 7 días sin uso (se reactiva desde el panel) y el correo de Supabase permite pocos envíos por hora (alcanza para confirmar cuentas).
