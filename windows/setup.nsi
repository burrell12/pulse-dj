Unicode True
!include MUI2.nsh
!include x64.nsh
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PulseDJ"
Name "Pulse DJ"
OutFile "..\out\PulseDJ-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Pulse DJ"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true
VIProductVersion "2.1.0.0"
VIAddVersionKey "ProductName" "Pulse DJ"
VIAddVersionKey "FileDescription" "Pulse DJ for Windows x64"
VIAddVersionKey "FileVersion" "2.1.0.0"
VIAddVersionKey "LegalCopyright" "Pulse DJ"
!define MUI_ICON "PulseDJ.ico"
!define MUI_UNICON "PulseDJ.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install Pulse DJ 2.1"
!define MUI_WELCOMEPAGE_TEXT "Install Smart Mix and Pro DJ for this Windows account and add shortcuts to the Desktop and Start menu.$\r$\n$\r$\nClose Pulse DJ before updating. Your music library stays in your local app data folder.$\r$\n$\r$\nRequires 64-bit Windows, .NET Framework 4.8 and Microsoft Edge WebView2 Runtime."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\PulseDJ.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Pulse DJ"
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Remove the app and shortcuts. Your music, settings and crates will remain in %LOCALAPPDATA%\PulseDJ\Profile."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Pulse DJ needs 64-bit Windows."
    Abort
  ${EndIf}
  SetRegView 64
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  ${If} $0 < 528040
    MessageBox MB_OK|MB_ICONSTOP "Install Microsoft .NET Framework 4.8 or newer, then run the installer again."
    Abort
  ${EndIf}
FunctionEnd

Section "Install"
  SetShellVarContext current
  SetRegView 64
  SetOutPath "$INSTDIR"
  File /r "..\out\PulseDJ\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Pulse DJ.lnk" "$INSTDIR\PulseDJ.exe"
  CreateShortcut "$SMPROGRAMS\Pulse DJ.lnk" "$INSTDIR\PulseDJ.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "Pulse DJ"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "2.1.0"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\PulseDJ.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  Delete "$DESKTOP\Pulse DJ.lnk"
  Delete "$SMPROGRAMS\Pulse DJ.lnk"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  Delete "$INSTDIR\app\index.html"
  Delete "$INSTDIR\app\main.js"
  Delete "$INSTDIR\app\main.js.LEGAL.txt"
  Delete "$INSTDIR\app\worker.js"
  Delete "$INSTDIR\app\licenses.txt"
  Delete "$INSTDIR\app\inter.woff2"
  Delete "$INSTDIR\app\space-grotesk.woff2"
  Delete "$INSTDIR\app\style.css"
  Delete "$INSTDIR\app\pro.css"
  Delete "$INSTDIR\app\smart.css"
  RMDir "$INSTDIR\app"
  Delete "$INSTDIR\PulseDJ.exe"
  Delete "$INSTDIR\PulseDJ.exe.config"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2-LICENSE.txt"
  Delete "$INSTDIR\WebView2-NOTICE.txt"
  Delete "$INSTDIR\Readme.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
