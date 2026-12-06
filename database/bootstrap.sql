-- Run once per isolated database as an authorized PostgreSQL administrator.
-- Credentials are provided by psql environment variables; never place real values in Git.
\set ON_ERROR_STOP on
\getenv migration_password VIRGINS_MIGRATION_PASSWORD
\getenv probe_password VIRGINS_PROBE_PASSWORD
\getenv identity_password VIRGINS_IDENTITY_PASSWORD
\getenv match_password VIRGINS_MATCH_PASSWORD
\getenv connect_password VIRGINS_CONNECT_PASSWORD
\getenv secure_password VIRGINS_SECURE_PASSWORD
\getenv plus_password VIRGINS_PLUS_PASSWORD
BEGIN;
SELECT 'CREATE ROLE virgins_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'virgins_migrator') \gexec
SELECT 'CREATE ROLE virgins_probe LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'virgins_probe') \gexec
ALTER ROLE virgins_migrator NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
ALTER ROLE virgins_probe NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
SELECT 'CREATE ROLE virgins_identity LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'virgins_identity') \gexec
ALTER ROLE virgins_identity NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
SELECT 'CREATE ROLE virgins_match LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='virgins_match') \gexec
ALTER ROLE virgins_match NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
SELECT 'CREATE ROLE virgins_connect LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='virgins_connect') \gexec
ALTER ROLE virgins_connect NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
SELECT 'CREATE ROLE virgins_secure LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='virgins_secure') \gexec
ALTER ROLE virgins_secure NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
SELECT 'CREATE ROLE virgins_plus LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='virgins_plus') \gexec
ALTER ROLE virgins_plus NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
SET LOCAL password_encryption = 'scram-sha-256';
ALTER ROLE virgins_migrator PASSWORD :'migration_password';
ALTER ROLE virgins_probe PASSWORD :'probe_password';
ALTER ROLE virgins_identity PASSWORD :'identity_password';
ALTER ROLE virgins_match PASSWORD :'match_password';
ALTER ROLE virgins_connect PASSWORD :'connect_password';
ALTER ROLE virgins_secure PASSWORD :'secure_password';
ALTER ROLE virgins_plus PASSWORD :'plus_password';
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT, CREATE ON DATABASE %I TO virgins_migrator', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO virgins_probe', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO virgins_identity', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO virgins_match', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO virgins_connect', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO virgins_secure', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO virgins_plus', current_database()) \gexec
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER ROLE virgins_plus SET search_path = pg_catalog;
ALTER ROLE virgins_plus SET statement_timeout = '5s';
ALTER ROLE virgins_plus SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE virgins_secure SET search_path = pg_catalog;
ALTER ROLE virgins_secure SET statement_timeout = '5s';
ALTER ROLE virgins_secure SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE virgins_connect SET search_path = pg_catalog;
ALTER ROLE virgins_connect SET statement_timeout = '5s';
ALTER ROLE virgins_connect SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE virgins_match SET search_path = pg_catalog;
ALTER ROLE virgins_match SET statement_timeout = '5s';
ALTER ROLE virgins_match SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE virgins_identity SET search_path = pg_catalog;
ALTER ROLE virgins_identity SET statement_timeout = '5s';
ALTER ROLE virgins_identity SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE virgins_probe SET search_path = pg_catalog;
ALTER ROLE virgins_probe SET statement_timeout = '3s';
ALTER ROLE virgins_probe SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE virgins_migrator SET search_path = pg_catalog;
COMMIT;
