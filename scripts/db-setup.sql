-- Run once as a superuser against the target database (after `prisma migrate deploy`):
--   psql -h localhost -p 5433 -U postgres -d virallens -v app_pw="'choose-a-password'" -f scripts/db-setup.sql
ALTER ROLE app_user PASSWORD :app_pw;
