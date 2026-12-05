; RTFLauncher kurulumu (NSIS) — yönetici izni istemez, kullanıcı klasörüne kurar
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define APP "RTFLauncher"
!define EXE "RTFLauncher.exe"
!define PUB "RTFMC"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP}"

Name "${APP}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "Software\${APP}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${APP} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "CompanyName" "${PUB}"
VIAddVersionKey "FileDescription" "${APP} Kurulumu"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "${PUB}"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "RTFLauncher'ı şimdi aç"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Turkish"

; açık launcher'ı kapatmasını iste (işlem öldürmeden)
Function CloseApp
  loop:
    FindWindow $0 "Chrome_WidgetWin_1" "RTFLauncher"
    IntCmp $0 0 done
    IfSilent 0 +3
      Sleep 1000
      Goto loop
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "RTFLauncher şu an açık. Kapatıp Yeniden Dene'ye bas." IDRETRY loop
    Abort
  done:
FunctionEnd
Function un.CloseApp
  loop:
    FindWindow $0 "Chrome_WidgetWin_1" "RTFLauncher"
    IntCmp $0 0 done
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "RTFLauncher şu an açık. Kapatıp Yeniden Dene'ye bas." IDRETRY loop
    Abort
  done:
FunctionEnd

Section "Kur" SecMain
  Call CloseApp
  SetOutPath "$INSTDIR"
  ; eski sürümün dosyalarını temizle (kullanıcı verisi AppData\Roaming\.rtflauncher içinde, ona dokunulmaz)
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRCDIR}\*.*"
  File "/oname=$INSTDIR\rtf.ico" "icon.ico"
  WriteUninstaller "$INSTDIR\Kaldir.exe"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\rtf.ico"
  CreateDirectory "$SMPROGRAMS\${APP}"
  CreateShortcut "$SMPROGRAMS\${APP}\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\rtf.ico"
  CreateShortcut "$SMPROGRAMS\${APP}\${APP}'ı kaldır.lnk" "$INSTDIR\Kaldir.exe"
  WriteRegStr HKCU "Software\${APP}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${PUB}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\rtf.ico"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Kaldir.exe"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\Kaldir.exe" /S'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"
SectionEnd

; otomatik güncelleme sessiz kurar (/S): bittiğinde launcher'ı yeniden aç
Function .onInstSuccess
  IfSilent 0 +2
    Exec '"$INSTDIR\${EXE}"'
FunctionEnd

Section "Uninstall"
  Call un.CloseApp
  Delete "$DESKTOP\${APP}.lnk"
  RMDir /r "$SMPROGRAMS\${APP}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\${APP}"
SectionEnd
