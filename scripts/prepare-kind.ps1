$ErrorActionPreference = "Stop"
Import-Module (Join-Path $PSHOME "Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1")
Set-Location (Split-Path -Parent $PSScriptRoot)
[void](New-Item -Path ".local" -ItemType Directory -Force)
function Get-PulseOpsDependency([string]$Url,[string]$Name,[string]$Sha256) {
    $destination = Join-Path ".local" $Name
    if (-not (Test-Path -LiteralPath $destination)) {
        Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $destination
    }
    if ((Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash -ne $Sha256) {
        throw "Unexpected checksum for $Name"
    }
}
Get-PulseOpsDependency "https://github.com/kubernetes-sigs/kind/releases/download/v0.31.0/kind-windows-amd64" "kind.exe" "2C3A9FF954DE16244380778683CF99E271BFC2FAC9C6C4E797E4623C45E59D9D"
Get-PulseOpsDependency "https://get.helm.sh/helm-v3.18.6-windows-amd64.zip" "helm-v3.18.6-windows-amd64.zip" "4263320A8D70DF0BB1E245534FBA1B541F9889005CDB68DEC9798B197C3F66B0"
if (-not (Test-Path -LiteralPath ".local/helm.exe")) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath ".local/helm-v3.18.6-windows-amd64.zip").Path)
    try {
        [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("windows-amd64/helm.exe"), (Join-Path (Get-Location) ".local/helm.exe"), $false)
    } finally {
        $archive.Dispose()
    }
}
if ((Get-FileHash -LiteralPath ".local/helm.exe" -Algorithm SHA256).Hash -ne "2BB5C4E862A71B16B4E819C241640D744899CB9D710548C9737C1007F56F442B") {
    throw "Unexpected Helm binary"
}
Get-PulseOpsDependency "https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.8.0/components.yaml" "metrics.yaml" "FF64D1A13B9AC3B0635F0DD985815FB44C23EED4706C04E5DB1DAADF6BC0A83B"
Get-PulseOpsDependency "https://raw.githubusercontent.com/argoproj/argo-cd/v3.6.7/manifests/core-install.yaml" "argo-core.yaml" "4EF58C3726ADA9932DE025AC6891CF473E2AEFACFBF4D70B63A44F287947094F"
Write-Output "Kind, Helm and local cluster manifests verified."
