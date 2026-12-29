param(
  [Parameter(Mandatory = $true)]
  [string]$Version,
  [string]$Notes = "Mejoras y nuevas funciones en Lector Local PDF"
)

$ErrorActionPreference = "Stop"

# Variables de entorno en disco D:
$env:RUSTUP_HOME = "D:\rust\rustup"
$env:CARGO_HOME = "D:\rust\cargo"
$env:PATH = "D:\rust\cargo\bin;$env:PATH"

$KeyPath = "D:\rust\tauri-updater-keys\lector-local.key"
if (-not (Test-Path $KeyPath)) {
  Write-Error "No se encontró la clave privada en $KeyPath"
}

$env:TAURI_SIGNING_PRIVATE_KEY = [System.IO.File]::ReadAllText($KeyPath)
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""

Write-Host "Compilando Lector Local PDF v$Version firmado..." -ForegroundColor Cyan
npm.cmd run desktop:build

$SetupName = "Lector Local PDF_${Version}_x64-setup.exe"
$SetupPath = "src-tauri\target\release\bundle\nsis\$SetupName"
$SigPath = "$SetupPath.sig"

if (-not (Test-Path $SigPath)) {
  Write-Error "No se encontró el archivo de firma $SigPath"
}

$Signature = ([System.IO.File]::ReadAllText($SigPath)).Trim()
$PubDate = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$DownloadUrl = "https://github.com/NavajasLocas77/Lector-local/releases/download/v${Version}/$([Uri]::EscapeDataString($SetupName))"

$Latest = [ordered]@{
  version   = $Version
  notes     = $Notes
  pub_date  = $PubDate
  platforms = [ordered]@{
    "windows-x86_64" = [ordered]@{
      signature = $Signature
      url       = $DownloadUrl
    }
  }
}

$OutDir = "D:\rust\release-artifacts\v$Version"
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$Latest | ConvertTo-Json -Depth 4 | Set-Content -Path "$OutDir\latest.json" -Encoding UTF8
Copy-Item $SetupPath "$OutDir\$SetupName" -Force
Copy-Item $SigPath "$OutDir\$SetupName.sig" -Force

Write-Host "`nListo para subir a GitHub Releases (tag: v$Version):" -ForegroundColor Green
Write-Host "  1) $OutDir\$SetupName"
Write-Host "  2) $OutDir\$SetupName.sig"
Write-Host "  3) $OutDir\latest.json"
