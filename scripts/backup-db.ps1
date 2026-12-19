# Backup otomatis PostgreSQL msp_portal untuk Windows (Task Scheduler / manual)
param(
  [string]$BackupDir = "$PSScriptRoot\..\backups",
  [int]$RetentionDays = 14,
  [string]$DatabaseName = "msp_portal",
  [string]$PgUser = "postgres",
  [string]$PgHost = "localhost",
  [int]$PgPort = 5432
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$OutFile = Join-Path $BackupDir "msp_portal_$Timestamp.sql"

pg_dump -h $PgHost -p $PgPort -U $PgUser -d $DatabaseName -f $OutFile
Write-Host "[backup] Selesai: $OutFile"

$Cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "msp_portal_*.sql" |
  Where-Object { $_.LastWriteTime -lt $Cutoff } |
  Remove-Item -Force

Write-Host "[backup] Rotasi backup > $RetentionDays hari selesai."
