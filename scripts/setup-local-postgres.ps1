<#
 Sets up a portable PostgreSQL 17 + pgvector in C:\Manoj\Tools\pg WITHOUT Docker or admin rights.
 Review before running. It:
   1. downloads the official EDB PostgreSQL 17 zip, extracts it
   2. downloads a community-built pgvector for Windows (andreiramani/pgvector_pgsql_windows, UNOFFICIAL
      CI build - it loads into the database process; acceptable for a local dev DB with no real data)
   3. copies vector.dll + extension files into Postgres, initialises a cluster, starts it on port 5433
 Usage:  powershell -ExecutionPolicy Bypass -File scripts\setup-local-postgres.ps1
 Stop:   C:\Manoj\Tools\pg\x\pgsql\bin\pg_ctl.exe -D C:\Manoj\Tools\pg\data stop
#>
$ErrorActionPreference = "Stop"
function Assert-Ok($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE). If it is -1073741515, install the Visual C++ runtime as admin: winget install -e --id Microsoft.VCRedist.2015+.x64" } }
$root = "C:\Manoj\Tools\pg"; $pg = "$root\x\pgsql"; $port = 5433
New-Item -ItemType Directory -Force "$root\dl" | Out-Null
if (-not (Test-Path $pg)) {
  curl.exe -L -o "$root\dl\pg.zip" https://get.enterprisedb.com/postgresql/postgresql-17.6-1-windows-x64-binaries.zip
  Expand-Archive "$root\dl\pg.zip" -DestinationPath "$root\x" -Force
}
if (-not (Test-Path "$root\vec")) {
  curl.exe -L -o "$root\dl\vector.zip" https://github.com/andreiramani/pgvector_pgsql_windows/releases/download/1.0.0/vector.v1.0.0-pg17.zip
  Expand-Archive "$root\dl\vector.zip" -DestinationPath "$root\vec" -Force
}
Copy-Item "$root\vec\lib\vector.dll" "$pg\lib\" -Force
Copy-Item "$root\vec\share\extension\*" "$pg\share\extension\" -Force
if (-not (Test-Path "$root\data")) {
  Set-Content -Path "$root\pw.txt" -Value "postgres" -NoNewline -Encoding ascii
  & "$pg\bin\initdb.exe" -D "$root\data" -U postgres --pwfile="$root\pw.txt" -A scram-sha-256 -E UTF8
  Assert-Ok "initdb"
  Remove-Item "$root\pw.txt"
}
& "$pg\bin\pg_ctl.exe" -D "$root\data" -o "-p $port" -l "$root\pg.log" -w start
Assert-Ok "pg_ctl start"
$env:PGPASSWORD = "postgres"
& "$pg\bin\psql.exe" -h localhost -p $port -U postgres -tc "SELECT 1 FROM pg_database WHERE datname='virallens'" | Select-String 1 | Out-Null
if (-not $?) { & "$pg\bin\psql.exe" -h localhost -p $port -U postgres -c "CREATE DATABASE virallens" }
& "$pg\bin\psql.exe" -h localhost -p $port -U postgres -d virallens -c "CREATE EXTENSION IF NOT EXISTS vector" -c "SELECT '[1,2,3]'::vector <=> '[1,2,4]'::vector AS pgvector_works"
Assert-Ok "CREATE EXTENSION vector"
Write-Host "Postgres ready on port $port (user postgres / password postgres, db virallens)."
