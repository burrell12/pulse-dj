# Build from the bundled dist folder. To refresh the mixer, run npm ci,
# npm test and npm run build from the project root before this script.
param([string]$MakeNSIS = "${env:ProgramFiles(x86)}\NSIS\makensis.exe")
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$root = (Get-Location).Path
$out = Join-Path $root "out"
$bundle = Join-Path $out "PulseDJ"
$sdk = Join-Path $out "WebView2-1.0.3650.58"
$archive = "$sdk.zip"
$compiler = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
New-Item -ItemType Directory -Force -Path $out | Out-Null
if (!(Test-Path $archive)) {
  Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3650.58/microsoft.web.webview2.1.0.3650.58.nupkg" -OutFile $archive
}
if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne "911a472128c82ac8baa0c486c23342cc9dd6e7dc50d754e676726642ca065c60") {
  throw "Wrong WebView2 SDK checksum"
}
Expand-Archive -Path $archive -DestinationPath $sdk -Force
$lib = "$sdk\lib\net462"
$assemblies = @("$lib\Microsoft.Web.WebView2.Core.dll", "$lib\Microsoft.Web.WebView2.WinForms.dll")
if (Test-Path $bundle) { Remove-Item $bundle -Force -Recurse }
New-Item -ItemType Directory "$bundle\app" -Force | Out-Null
Copy-Item dist\* "$bundle\app"
Copy-Item $assemblies $bundle
Copy-Item "$sdk\runtimes\win-x64\native\WebView2Loader.dll" $bundle
Copy-Item "$sdk\LICENSE.txt" "$bundle\WebView2-LICENSE.txt"
Copy-Item "$sdk\NOTICE.txt" "$bundle\WebView2-NOTICE.txt"
Copy-Item windows\Readme.txt,windows\PulseDJ.exe.config $bundle
& $compiler /nologo /platform:x64 /target:winexe /optimize+ /win32manifest:windows\app.manifest /win32icon:windows\PulseDJ.ico "/out:$bundle\PulseDJ.exe" /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "/reference:$($assemblies[0])" "/reference:$($assemblies[1])" windows\PulseDJ.cs
if ($LASTEXITCODE -ne 0) { throw "Desktop compilation failed" }
Compress-Archive -Path $bundle -DestinationPath "$out\PulseDJ-Windows.zip" -Force
& $MakeNSIS windows\setup.nsi
if ($LASTEXITCODE -ne 0) { throw "Setup build failed" }
