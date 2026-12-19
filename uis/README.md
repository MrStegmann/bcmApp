# uis (Backoffice Web)

Espacio reservado para la futura aplicación web / backoffice de BCMApp (anteriormente `bcmWeb`).

## Recomendación al inicializar
- Cuando se añada la app web aquí, considera migrar la parte JS/TS (`app/` y `uis/`) a `pnpm workspaces` + Turborepo o Nx para compartir paquetes TS y caché de tareas.
- Mantén un `.env.example` propio y usa el prefijo de tags `uis-vX.Y.Z` para releases independientes.
